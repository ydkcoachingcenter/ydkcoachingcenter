# YDK Coaching Center – TypeScript + Node.js

Express (TypeScript) server + Firebase Firestore. The browser code is also TypeScript.

## Structure
```
ydk-coaching-ts/
├── package.json  tsconfig.json  .env.example  .gitignore
├── src/                      Server (TypeScript)
│   ├── server.ts             Express app: security headers, static files, routes
│   ├── config.ts             Reads .env
│   ├── firebase.ts           Firestore connection (firebase-admin)
│   ├── types.ts              Shared types (classes, streams, statuses, Inquiry, Review)
│   └── routes/
│       ├── inquiry.ts        POST /api/inquiry   (validate with zod, save to Firestore)
│       ├── reviews.ts        Public review submission and approved review list
│       └── admin.ts          Admin login, manage enquiries, approve/reject reviews
├── client/                   Browser code (TypeScript, compiled to public/assets/js)
│   ├── main.ts               Menu, course tabs, enquiry and review forms
│   ├── admin.ts              Admin dashboard
│   └── tsconfig.json
├── public/                   index.html, admin/index.html, CSS
└── scripts/hash.ts           Makes the admin password hash
```

## Setup
1. Install Node.js 20+.
2. `npm install`
3. Firebase console: create project > Firestore Database > Create. Project settings > Service accounts > Generate new private key. Store the downloaded JSON outside this project, for example at `~/.config/ydkcoachingcenter/service-account.json`.
4. `cp .env.example .env`, then set `FIREBASE_SERVICE_ACCOUNT_PATH` to the JSON file's absolute path (for example `/Users/your-username/.config/ydkcoachingcenter/service-account.json`), along with:
   - `JWT_SECRET` (long random string)
   - `ADMIN_PASSWORD_HASH`: run `npm run hash -- "YourPassword"` and paste the result in single quotes
5. Firestore rules: deny all public access (the server uses admin access):
   `match /{document=**} { allow read, write: if false; }`
6. `npm run dev` and open http://localhost:3000 (admin: /admin/)

Student and parent reviews are saved to the `student_reviews` Firestore collection by default. They remain pending until an administrator approves them in `/admin/`; only approved reviews with publication consent appear on the homepage. Public review cards display the reviewer's first name and role only. Set `REVIEW_COLLECTION` to use a different collection name.

## Deploy to Vercel
1. Push the project to GitHub and import the repository in Vercel. Vercel detects the Express app in `src/server.ts`; [vercel.json](./vercel.json) runs the `build` script to compile both the browser assets and server. Static files in `public/` are served by Vercel.
2. In Vercel project settings > Environment Variables, add:
   - `JWT_SECRET`: a long random string
   - `ADMIN_PASSWORD_HASH`: the hash generated with `npm run hash -- "YourPassword"`
   - `FIREBASE_SERVICE_ACCOUNT_JSON`: the full contents of the Firebase service-account JSON file
   - `INQUIRY_COLLECTION`: `inquiries` (optional; this is the default)
   - `REVIEW_COLLECTION`: `student_reviews` (optional; this is the default)
3. Add the variables to the Production environment (and Preview if you want preview deployments to use Firebase), then redeploy.

Do not upload the service-account JSON to GitHub. Keep it outside the project for local development; for Vercel, store its contents in the encrypted environment variable above. The project ID is included in that JSON, so no separate project ID setting is needed.

## Other production hosts
For a host that can store files, set `FIREBASE_SERVICE_ACCOUNT_PATH` to the service-account JSON file's absolute path, then run `npm run build` and `npm start` behind HTTPS.
