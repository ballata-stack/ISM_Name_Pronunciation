# Name Pronunciation and Spelling

An International School Manila student form for Google sign-in, a roster spelling check and a pronunciation recording. GitHub holds the code. Vercel serves the form and microphone recorder. Your school Google account owns the Sheet and the WAV files.

## 1. Prepare the roster in Google

1. Sign in to Google Drive with the **@ismanila.org** account that will own the project. Create a blank Google Sheet and a restricted Drive folder for recordings. In Drive, copy the folder link.
2. In your Sheet, open **Extensions → Apps Script**. On your computer, open the repository’s **school/Code.gs** in a plain-text editor. Copy the entire file, replace the sample code in the script editor’s **Code.gs**, and click **Save**.
3. Reload the Sheet. Choose **Name & Voice → Set up this sheet**. Authorize your script with your ISM account and paste the folder link when prompted. Leaving the folder box empty lets the script create a private folder.
4. In the **Roster** tab, enter each student’s **full name in A** and **school Google sign-in email in B**, starting in row 2. Use one row per email. Add your own name and ISM email for a test.

Already using the earlier school kit? Open the same spreadsheet-bound Apps Script project and replace its Code.gs. Your roster, submissions, and selected Drive folder carry over. Reload the Sheet to see **Set Vercel site address**.

## 2. Get the Google sign-in link

1. In Apps Script, select **Deploy → New deployment**. Click the gear beside **Select type** and choose **Web app**.
2. Under **Execute as**, select **Me**. For **Who has access**, select the option for users in **International School Manila** or **ismanila.org**. Click **Deploy**.
3. Copy the **Web app URL** ending in **/exec**. You will paste it into Vercel in step 4.

For an existing deployment, choose **Deploy → Manage deployments**, select the existing web app, click the pencil, select **Version → New version**, and click **Deploy**. Use its existing /exec link. If your Google Workspace account has no school-only access option, ask ISM IT about internal web app deployments.

## 3. Put the project on GitHub

1. Extract the ZIP on your computer. On GitHub, create a repository, for example **ism-name-pronunciation**. A private repository works with an authorized Vercel integration.
2. Use **uploading an existing file** in an empty repository, **Add file → Upload files**, or GitHub Desktop. Add the extracted project contents. The repository’s top level should contain **vercel.json**, **build.mjs**, **web/**, and **school/**. Commit the files.
3. Keep the class roster, recordings and school credentials in Google. The project contains everything GitHub needs.

## 4. Import the repository into Vercel

1. Sign in to Vercel and open **Add New → Project**. Connect GitHub, select the repository, and click **Import**.
2. Leave **Root Directory** at the repository root. Use **Other** if Vercel asks for a framework. The included **vercel.json** sets the build command to **node build.mjs** and the output directory to **dist**.
3. Expand **Environment Variables**. Add **SCHOOL_APP_URL** with the Google Web app URL ending in **/exec**. Apply it to **Production**. Click **Deploy**.
4. Copy the project’s stable **Production domain**, such as **https://your-project.vercel.app**. In your Sheet, choose **Name & Voice → Set Vercel site address** and paste that address. Use this same address when sharing the form with students. A custom domain also works when you use its exact HTTPS address in both places.
5. If you already deployed before setting SCHOOL_APP_URL, save the variable under **Project Settings → Environment Variables**, then redeploy the production deployment so the build includes it.

## 5. Test before sending the link to your class

1. Visit your Vercel production address. Click **Continue with Google** and use the ISM account you put on the roster.
2. On the Google page, click **Open my form**. Keep the Google tab open. The Vercel form opens in a second tab with your roster name already displayed.
3. Select the correct spelling option. Try entering a correction with an accent. Click **Record my name**, allow the microphone, record your full name, and click **Stop recording**. Listen back, then choose **Submit my entry**.
4. Wait for **Your entry is saved**. In the roster, **C** holds the spelling choice, **D** the correction, **E** opens the audio in Drive, **F** downloads the WAV, **G** shows the submission time, and **H** gives the recording length. **Submissions** keeps earlier entries.
5. Try one rostered student account before sending the Vercel production link to the rest of the class. Students need the website link only. Share the Sheet and audio folder with individual staff members who need them.

## How sign-in and recording work

Google signs the student in and checks the email against the roster on every school request. The browser pairs that Google tab with the Vercel form. The microphone records on the Vercel page, and the browser passes the finished clip to the school tab when the student submits. Your Google Apps Script writes a playable WAV into the selected folder.

The Vercel build publishes only the files in **web/** and the school sign-in URL. Names, emails and recordings are handled in the student’s browser and your Google Workspace. The browser uses temporary random values to connect the two tabs. The project has no Vercel database, Google service-account key, or separate recorder host. Google asks the deploying teacher to authorize the script’s Sheets and Drive permissions. The selected folder sets the recording destination.

## Troubleshooting and updates

- **Sign-in is still being connected.** Check the exact SCHOOL_APP_URL value and redeploy Vercel. In the Sheet, set the Vercel production address, with https:// and no extra path.
- **The name does not appear.** Check column B against the email the student actually signed in with. The address must appear once with a full name in A. A missing school identity or duplicate email produces an error.
- **The form tab does not open.** Allow a new tab for the Google page and click **Open my form** again. Start at the configured Vercel production domain in one browser profile and allow site storage. A branch-preview URL has a different origin.
- **The Google tab closed.** Download a copy of the WAV from the open form, sign in again, then use **Other recording options → Choose an audio file** and submit. A submission is complete when the form shows the saved receipt.
- **Microphone access is blocked.** Allow the microphone for the Vercel production address, or upload a clip of 30 seconds or less. The form accepts common browser-supported audio formats and saves WAV.
- **Changing the website.** Push edits to the repository’s production branch. Vercel rebuilds the student site. Changes to **school/Code.gs** also need to be copied into Apps Script and deployed as a new version. Use **Name & Voice → Choose recordings folder** to change where future WAVs go.

Official references include [Vercel for GitHub](https://vercel.com/docs/git/vercel-for-github), [Vercel environment variables](https://vercel.com/docs/environment-variables/managing-environment-variables), [Google web app deployments](https://developers.google.com/apps-script/guides/web), and [Google’s guidance for opening a separate recording window](https://developers.google.com/apps-script/guides/support/troubleshooting#permissions_policy_violation).
