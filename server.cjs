require('dotenv').config({ path: 'key.env' });
const express = require('express');
const cors = require('cors');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');
const { GoogleGenAI } = require('@google/genai');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });
const PORT = process.env.PORT || 3000;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const ai = GEMINI_API_KEY ? new GoogleGenAI({ apiKey: GEMINI_API_KEY }) : null;

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

const hospitals = [
  { id:'H01', name:'Father Muller Medical College Hospital', distanceKm:3.1, beds:18, icuBeds:6, traumaSurgery:true, ventilators:6, oxygen:30, blood:{'O+':8,'A+':6,'B+':5,'AB+':2}, specialties:['trauma','emergency','surgery','critical-care'], city:'Mangaluru' },
  { id:'H02', name:'A.J. Hospital & Research Centre', distanceKm:5.4, beds:22, icuBeds:5, traumaSurgery:true, ventilators:7, oxygen:34, blood:{'O+':10,'A+':7,'B+':6,'AB+':3}, specialties:['emergency','general','surgery','critical-care'], city:'Mangaluru' },
  { id:'H03', name:'KMC Hospital, Dr B R Ambedkar Circle', distanceKm:6.8, beds:20, icuBeds:7, traumaSurgery:true, ventilators:8, oxygen:38, blood:{'O+':12,'A+':8,'B+':7,'AB+':3}, specialties:['trauma','emergency','critical-care','surgery','orthopaedics'], city:'Mangaluru' }
];
const distributors = { blood:[{name:'Regional Blood Network',etaMin:22}], oxygen:[{name:'MedGas Rapid Supply',etaMin:18}], ventilator:[{name:'Critical Equipment Pool',etaMin:35}], medicines:[{name:'Emergency Medical Distributor',etaMin:28}] };
const liveCases = [
  {id:'TR-1042',patient:'Emergency Case A',severity:'High',triageLevel:'Level 2 - High Priority',requirement:'Trauma surgery + ICU bed',location:'Kankanady, Mangaluru',status:'Awaiting hospital match',lat:12.8628,lon:74.8526},
  {id:'TR-1043',patient:'Emergency Case B',severity:'Moderate',triageLevel:'Level 3 - Urgent',requirement:'General bed + O+ blood',location:'Kottara, Mangaluru',status:'Resource check pending',lat:12.9141,lon:74.8560},
  {id:'TR-1044',patient:'Emergency Case C',severity:'Severe',triageLevel:'Level 1 - Immediate',requirement:'ICU + ventilator',location:'Kuntikana, Mangaluru',status:'Critical',lat:12.9005,lon:74.8578}
];
const telemetry = { icuPatients:14, traumaSpo2:98, triageQueue:3, priority:{id:'PX–89021',heartRate:112,spo2:93,bp:'100/65'}, patient:{heartRate:72,spo2:98,bp:'120/80',temperature:'98.6'} };

const sleep = ms => new Promise(r => setTimeout(r, ms));
const stripDataUri = v => String(v || '').replace(/^data:[^;]+;base64,/i, '').trim();
function parseJsonResponse(raw) { let t=String(raw||'').trim().replace(/^```json\s*/i,'').replace(/^```\s*/i,'').replace(/\s*```$/i,''); const a=t.indexOf('{'), b=t.lastIndexOf('}'); if(a>=0&&b>a)t=t.slice(a,b+1); return JSON.parse(t); }
async function callModel(model, contents, retries=2) { let last; for(let i=0;i<=retries;i++){try{return await ai.models.generateContent({model,contents,config:{responseMimeType:'application/json'}})}catch(e){last=e;if(!/503|429|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|temporarily/i.test(String(e?.message||e))||i===retries)break;await sleep(1000*2**i)}} throw last; }
async function analyzeWithGemini(imageBase64,mimeType){
  if(!ai) throw new Error('Gemini API key is missing. Add GEMINI_API_KEY to key.env.');
  const prompt=`You are an emergency-triage assistant for a hackathon prototype. Analyze ONLY what can reasonably be observed in the attached image. Do not diagnose disease. Do not prescribe medicines. Do not invent medical history or vital signs. Return ONLY valid JSON using these fields: isWound (boolean), requiresMedicalAttention (boolean), severity (Low|Moderate|High|Severe), confidence (string percentage), observations (string), triageLevel (string), recommendedAction (string), resourceNeeds (object with icu, traumaSurgery, ventilator, oxygen, bloodGroup, medicines). If the image is not a wound/injury image, set isWound false. High/Severe should be reserved for visibly concerning trauma. Keep resourceNeeds conservative and based only on visible severity.`;
  const contents=[{role:'user',parts:[{text:prompt},{inlineData:{mimeType:mimeType||'image/jpeg',data:stripDataUri(imageBase64)}}]}];
  let last; for(const model of ['gemini-3.5-flash-lite','gemini-3.1-flash-lite']){try{const r=await callModel(model,contents,2);return {...parseJsonResponse(r.text),modelUsed:model,source:'Gemini'}}catch(e){last=e}} throw last||new Error('Gemini request failed.');
}
function scoreHospital(h,needs,severity){let s=0;if(needs.traumaSurgery&&h.traumaSurgery)s+=40;if(needs.icu&&h.icuBeds>0)s+=30;if(!needs.icu&&h.beds>0)s+=20;if(needs.ventilator&&h.ventilators>0)s+=25;if(needs.oxygen&&h.oxygen>0)s+=15;if(needs.bloodGroup&&(h.blood[needs.bloodGroup]||0)>0)s+=20;if(severity==='Severe'&&h.traumaSurgery)s+=15;if(severity==='High'&&h.specialties.includes('emergency'))s+=10;return s+Math.max(0,12-h.distanceKm)}
function coordinateCase(input={}){const n={icu:!!input.icu,traumaSurgery:!!input.traumaSurgery,ventilator:!!input.ventilator,oxygen:!!input.oxygen,bloodGroup:input.bloodGroup||'',medicines:!!input.medicines};const ranked=hospitals.map(h=>({hospital:h,score:scoreHospital(h,n,input.severity||'Moderate')})).sort((a,b)=>b.score-a.score);const chosen=ranked[0].hospital;const checks=[];if(n.icu)checks.push({type:'icu',label:'ICU bed',available:chosen.icuBeds>0,quantity:chosen.icuBeds});if(n.ventilator)checks.push({type:'ventilator',label:'Ventilator',available:chosen.ventilators>0,quantity:chosen.ventilators});if(n.oxygen)checks.push({type:'oxygen',label:'Oxygen',available:chosen.oxygen>0,quantity:chosen.oxygen});if(n.bloodGroup){const q=chosen.blood[n.bloodGroup]||0;checks.push({type:'blood',label:`${n.bloodGroup} blood`,available:q>0,quantity:q})}if(n.medicines)checks.push({type:'medicines',label:'Required emergency medicines',available:false,quantity:0});const missing=checks.filter(x=>!x.available);const supplyRequests=missing.map(x=>({type:x.type,label:x.label,distributor:(distributors[x.type]||[{name:'Manual procurement desk',etaMin:null}])[0].name,etaMin:(distributors[x.type]||[{etaMin:null}])[0].etaMin,status:'Dispatch request created'}));return{selectedHospital:chosen,rankedHospitals:ranked.map(x=>({id:x.hospital.id,name:x.hospital.name,distanceKm:x.hospital.distanceKm,score:Math.round(x.score)})),resourceChecks:checks,missingResources:missing,supplyRequests}}

app.get('/api/status',(_req,res)=>res.json({gemini:!!GEMINI_API_KEY,mapbox:!!process.env.MAPBOX_ACCESS_TOKEN,fhir:!!process.env.FHIR_BASE_URL,abdm:!!process.env.ABDM_CLIENT_ID,mode:{hospitalData:'simulated',ambulanceTelemetry:'simulated',routing:process.env.MAPBOX_ACCESS_TOKEN?'mapbox':'simulated'}}));
app.get('/api/dashboard',(_req,res)=>{ telemetry.icuPatients=Math.max(10,telemetry.icuPatients+(Math.random()>.92?(Math.random()>.5?1:-1):0)); telemetry.traumaSpo2=Math.max(94,Math.min(99,telemetry.traumaSpo2+(Math.random()>.65?(Math.random()>.5?1:-1):0))); telemetry.triageQueue=Math.max(0,telemetry.triageQueue+(Math.random()>.85?(Math.random()>.5?1:-1):0)); telemetry.priority.heartRate=Math.max(88,Math.min(126,telemetry.priority.heartRate+(Math.random()>.55?(Math.random()>.5?2:-2):0))); telemetry.priority.spo2=Math.max(89,Math.min(97,telemetry.priority.spo2+(Math.random()>.6?(Math.random()>.5?1:-1):0))); res.json({telemetry,updatedAt:new Date().toISOString()}); });
app.get('/api/patient-vitals',(_req,res)=>{telemetry.patient.heartRate=Math.max(65,Math.min(82,telemetry.patient.heartRate+(Math.random()>.5?1:-1)));telemetry.patient.spo2=Math.max(96,Math.min(99,telemetry.patient.spo2));res.json({patient:telemetry.patient,updatedAt:new Date().toISOString(),source:'simulated wearable feed'})});
app.post('/api/analyze-wound',async(req,res)=>{try{if(!req.body?.imageBase64)return res.status(400).json({error:'No image uploaded.'});res.json({...await analyzeWithGemini(req.body.imageBase64,req.body.mimeType),actionPlan:'AI result is decision support only. A clinician should review before action.'})}catch(e){console.error(e);res.status(503).json({error:'Gemini is temporarily unavailable.',details:String(e?.message||e)})}});
app.post('/api/coordinate',(req,res)=>{try{const result=coordinateCase(req.body||{});io.emit('coordination:update',result);res.json(result)}catch(e){res.status(500).json({error:e.message})}});
app.get('/api/hospitals',(_req,res)=>res.json(hospitals));
app.get('/api/trauma-cases',(_req,res)=>res.json(liveCases));
app.post('/api/trauma-cases/:id/dispatch',(req,res)=>{const c=liveCases.find(x=>x.id===req.params.id);if(!c)return res.status(404).json({error:'Case not found.'});c.status='Dispatch initiated';io.emit('trauma:update',liveCases);res.json({ok:true,case:c})});
app.post('/api/appointments',(req,res)=>{const a={id:`APT-${Date.now().toString().slice(-6)}`,patient:req.body?.patient||'Demo Patient',facility:req.body?.facility||hospitals[0].name,date:req.body?.date||new Date().toISOString().slice(0,10),time:req.body?.time||'10:00',status:'Request received'};io.emit('appointment:new',a);res.json(a)});
app.get('/api/route',async(req,res)=>{
  const {fromLon,fromLat,toLon,toLat}=req.query;
  if([fromLon,fromLat,toLon,toLat].some(v=>v===undefined))return res.status(400).json({error:'fromLon, fromLat, toLon and toLat are required'});
  const a=[Number(fromLat),Number(fromLon)],b=[Number(toLat),Number(toLon)];
  if([...a,...b].some(v=>!Number.isFinite(v)))return res.status(400).json({error:'Invalid route coordinates'});
  const toRad=v=>v*Math.PI/180;
  const dLat=toRad(b[0]-a[0]),dLon=toRad(b[1]-a[1]);
  const h=Math.sin(dLat/2)**2+Math.cos(toRad(a[0]))*Math.cos(toRad(b[0]))*Math.sin(dLon/2)**2;
  const straightLineKm=6371*2*Math.atan2(Math.sqrt(h),Math.sqrt(1-h));

  // Trauma cases are synthetic demo locations. If the user's real GPS is far away
  // from one of those locations, a real Mapbox route can produce a ridiculous
  // multi-hour ambulance ETA. Keep the demo geographically plausible instead.
  if(straightLineKm>25){
    const etaSeconds=Math.round(Math.min(18,Math.max(8,10+straightLineKm*0.12))*60);
    return res.json({live:false,etaSeconds,distanceMeters:null,source:'simulated nearby emergency route',reason:'synthetic case location is outside the local demo radius'});
  }
  if(!process.env.MAPBOX_ACCESS_TOKEN)return res.json({live:false,etaSeconds:225,distanceMeters:null,source:'simulated local route'});
  try{
    const url=`https://api.mapbox.com/directions/v5/mapbox/driving-traffic/${fromLon},${fromLat};${toLon},${toLat}?alternatives=false&overview=false&access_token=${encodeURIComponent(process.env.MAPBOX_ACCESS_TOKEN)}`;
    const r=await fetch(url);
    if(!r.ok)throw new Error(`Mapbox ${r.status}`);
    const d=await r.json();
    const route=d.routes?.[0];
    if(!route)throw new Error('No route returned');
    const etaSeconds=Math.round(route.duration);
    // Guard the demo against implausible traffic-routing responses.
    if(etaSeconds>45*60)return res.json({live:false,etaSeconds:15*60,distanceMeters:null,source:'simulated local route',reason:'Mapbox returned an implausibly long emergency ETA'});
    res.json({live:true,etaSeconds,distanceMeters:Math.round(route.distance),source:'Mapbox driving-traffic'});
  }catch(e){res.status(502).json({error:'Mapbox routing unavailable',details:e.message})}
});
app.get('/api/fhir/patient/:id',async(req,res)=>{if(!process.env.FHIR_BASE_URL)return res.status(503).json({error:'FHIR integration is not configured.'});try{const headers={'Accept':'application/fhir+json'};if(process.env.FHIR_TOKEN)headers.Authorization=`Bearer ${process.env.FHIR_TOKEN}`;const r=await fetch(`${process.env.FHIR_BASE_URL.replace(/\/$/,'')}/Patient/${encodeURIComponent(req.params.id)}`,{headers});const text=await r.text();res.status(r.status).type('application/fhir+json').send(text)}catch(e){res.status(502).json({error:'FHIR server unavailable',details:e.message})}});

const dist=path.join(__dirname,'dist');app.use(express.static(dist));app.get('*',(req,res)=>res.sendFile(path.join(dist,'index.html')));
io.on('connection',socket=>socket.emit('system:ready',{message:'FirstAId coordination channel connected.',hospitalCount:hospitals.length,traumaCaseCount:liveCases.length}));
server.listen(PORT,()=>console.log(`FirstAId running at http://localhost:${PORT}`));
