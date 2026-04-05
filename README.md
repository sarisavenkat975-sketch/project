# SmartVote

SmartVote is a biometric voting demo built with React, Vite, and a lightweight Node-backed API layer. The current repository includes:

- Voter registration lookup
- Face verification and iris verification flow
- Backend-confirmed vote casting with duplicate-vote protection
- Tamper-evident vote ledger blocks with hashed biometric receipts
- Live admin dashboard data
- AI support endpoint
- Optional standalone Python/OpenCV face capture utility

## Stack

- Frontend: React + Vite
- Backend: Vite server middleware with Node.js API handlers
- Biometric UI: `face-api.js`
- Standalone camera utility: Python + OpenCV in `server/face_capture.py`
- Data store: in-memory mock data in `server/voterDatabase.js`

## Project Structure

```text
smart-voting-system/
|-- App.jsx
|-- index.jsx
|-- index.html
|-- constants.js
|-- types.js
|-- vite.config.js
|-- components/
|   |-- AdminDashboard.jsx
|   |-- BiometricModule.jsx
|   |-- ScannerOverlay.jsx
|-- services/
|   |-- electionService.js
|   |-- geminiService.js
|   |-- registrationService.js
|-- server/
|   |-- aiSupport.js
|   |-- face_capture.py
|   |-- smartVoteBackend.js
|   |-- voterDatabase.js
|-- package.json
|-- metadata.json
```

## Setup

### 1. Install Node dependencies

```bash
npm install
```

### 2. Configure AI support

Create `.env.local` and set:

```bash
GEMINI_API_KEY=your_server_side_key
```

If this key is missing, the voting app still runs, but AI support falls back to an unavailable message.

### 3. Start the app

```bash
npm run dev
```

### 4. Build the app

```bash
npm run build
```

### 5. Run the integration verification

```bash
npm run verify
```

## Optional Python Face Capture

The web app uses browser-side biometric detection. This repo also includes a standalone OpenCV face capture tool for local testing:

### Python dependencies

```bash
pip install opencv-python
```

### Run

```bash
python server/face_capture.py
```

Optional DNN model arguments:

```bash
python server/face_capture.py --dnn-prototxt server/models/deploy.prototxt --dnn-model server/models/res10_300x300_ssd_iter_140000_fp16.caffemodel
```

## Notes

- The current repository uses an in-memory voter store for demo purposes. Data resets when the dev server restarts.
- Duplicate voting is enforced server-side during vote submission.
- Sensitive voter inputs are hashed in the mock store instead of being kept in raw form.
- Biometric verification steps are tracked against a short-lived registration session.
- Vote records are appended to a tamper-evident chained ledger and exposed through the audit API.
- The admin dashboard now reads live backend data instead of hardcoded counts.
