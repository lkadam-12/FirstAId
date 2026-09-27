FIRSTAId — OLD UI + NEW GEMINI BACKEND

This package intentionally keeps the original UI files unchanged:
- index.html
- patient.html
- doctor.html
- trauma.html

Only the backend has been replaced/updated.

Setup on Windows PowerShell:
1. Extract this folder.
2. Copy key.env.example to key.env.
3. Put your teammate's Gemini API key in key.env.
4. Open PowerShell in this folder.
5. Run: npm.cmd install
6. Run: npm.cmd start
7. Open: http://localhost:3000

The backend:
- uses current Gemini 3.5 Flash-Lite first;
- retries temporary 429/5xx/high-demand failures;
- falls back to Gemini 3.1 Flash-Lite;
- accepts the image format sent by the original UI;
- returns actionPlan/recommendedAction fields expected by the original patient UI;
- does not generate an autonomous prescription.

Do not paste the API key into chat or into any HTML file.
