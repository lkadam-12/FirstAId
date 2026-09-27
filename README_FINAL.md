# FirstAId — integrated Figma + backend

This build keeps the Figma Make UI and connects it to the existing emergency-coordination backend.

## Connection functionality
- Gemini wound/clinical-image analysis via `/api/analyze-wound`
- Dynamic dashboard telemetry via `/api/dashboard`
- Dynamic patient wearable-style vitals via `/api/patient-vitals`
- Trauma queue via `/api/trauma-cases`
- Dispatch action via `/api/trauma-cases/:id/dispatch`
- Hospital/resource coordination via `/api/coordinate`
- Appointment endpoint retained
- Integration status via `/api/status`
- Optional Mapbox traffic-aware route via `/api/route`
- Optional authorized FHIR patient lookup via `/api/fhir/patient/:id`

## Data source clarification:
The included hospital resources and ambulance telemetry are simulated demo data. They are not claimed to be live hospital data. Real FHIR/ABDM/ambulance feeds require authorization and provider credentials.


LOCAL DEMO DATA
The demo hospital network is based on real Mangaluru institutions: Father Muller Medical College Hospital, A.J. Hospital & Research Centre, and KMC Hospital. The clinician names shown in the demo are publicly listed clinicians from Father Muller and Manipal/KMC sources; availability in the prototype is simulated and does not imply live affiliation or availability.
