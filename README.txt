FIRSTAId — FINAL HACKATHON BUILD

SETUP
1. Copy key.env.example to key.env.
2. Put your Gemini API key into key.env. Never paste the key into chat or browser code.
3. In PowerShell, inside this folder:
   npm.cmd install
   npm.cmd start
4. Open http://localhost:3000

WHAT THIS DEMONSTRATES
- Real Gemini image-based triage when the API is available.
- Patient portal with medical context and resource requirements.
- Doctor command center.
- Trauma response dashboard.
- Simulated hospital/bed/resource matching.
- Simulated missing-resource coordination with distributors.
- Appointment-request workflow.
- Demo cases for presentation when the AI service is temporarily unavailable.

IMPORTANT
Hospital, bed, resource, distributor, patient and ambulance data in this prototype are simulated.
AI output is triage/decision support, not a diagnosis or autonomous prescription.
As of now, the model does not use real hospital, blood bank or ambulance data.
