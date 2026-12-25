# "Get a better read": one-time setup (owner)

The app reads report photos on the phone first, for free. When the phone isn't sure, **Get a better read** sends the
pictures to Claude through this small server program (a Firebase Cloud Function). Until you do the steps below, the
button says "Not set up yet". Everything else works without it.

About the cost (estimate, Claude Opus 5.6 at 4 dollars per million tokens read and 20 per million written, about ₹86 a
dollar): a report costs roughly ₹3 to ₹6 for one photo, ₹5 to ₹7 for two photos, and ₹3 to ₹5 for PDF text. 5 dollars of
credit covers about 70 to 140 reports. The app allows at most 10 pictures a day for each signed-in person. The Google side
(sign-in, the function, Firestore) stays within the free allowance at this size.

## 1. Anthropic account, credit and key (in a browser, about 10 minutes)

1. Go to https://platform.claude.com and sign up. This is a separate account from claude.ai.
2. Billing: add a card and buy a small amount of credit (for example $5). Set a monthly spend limit in the same place.
3. API keys → Create key. Name it `reset-app`. Copy it.
   **Don't paste it in a chat, an email or a file in the repo.** It goes only into step 2.4 below.

## 2. Save the key in Firebase and switch the function on (once, on a computer)

You need a computer with a browser. The easiest way is Google Cloud Shell, which runs in the browser and needs no installs:

1. Open https://console.cloud.google.com/ → pick the project **reset-app-17bdb** → click the Cloud Shell icon (`>_`) at the top right.
2. In the Cloud Shell window, type these one at a time:
   ```bash
   git clone https://github.com/ankushrai19/reset-app.git && cd reset-app
   ```
   ```bash
   npm install -g firebase-tools
   ```
   ```bash
   firebase login --no-localhost
   ```
   (follow the link it shows, sign in with the same Google account, paste the code back)
3. Install what the function needs:
   ```bash
   cd functions && npm install && cd ..
   ```
4. Save the key (it asks for the value; paste the key from step 1.3 there and press Enter; it isn't shown on screen):
   ```bash
   firebase functions:secrets:set ANTHROPIC_API_KEY
   ```
5. Switch the function on:
   ```bash
   firebase deploy --only functions
   ```
   If it asks to turn on Cloud Functions, Cloud Build, Artifact Registry or Secret Manager, answer yes.
   At the end it prints a link ending in `/readReport`. It should be
   `https://asia-south1-reset-app-17bdb.cloudfunctions.net/readReport`.

Then, on your phone: sign in, upload a rough photo, tap **Get a better read**.

## Good to know

- To change the key later: repeat steps 2.4 and 2.5.
- To switch it off: `firebase functions:delete readReport --region asia-south1`. The button goes back to "Not set up yet".
- The server keeps no pictures. It stores only a count per person per day (`aiuse/{uid}` in Firestore) for the limit.
  The Firestore rules don't need to change: the app can't read or write that count, only the function can.
- Anthropic may keep what is sent for up to 30 days (the app's notice says so before anything is sent).
