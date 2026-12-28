# Gmail Cleaner

Clears spam, promotions and other junk out of Gmail, and keeps what matters.

It runs inside your own Google account and opens as a web page, so it works in the browser on Windows, Mac, iPhone, iPad, Samsung and other Android devices. There is nothing to install.

## What it does

1. Finds junk in the groups you pick: Spam, Promotions, Social, Forums, Updates.
2. Shows it grouped by sender. Untick anyone you want to keep.
3. Moves the rest to **Trash**. Gmail normally empties Trash after 30 days, so until then you can restore anything.

You can also switch on a daily cleanup. It is off at first, and it does not ask before moving mail, so try a few manual cleanups before you use it.

## What it always keeps

- Starred mail
- Senders and domains on your keep list

Outside the Spam folder, it also keeps:

- Mail Gmail marks as important
- Mail you have labelled
- Conversations you have replied to
- Subjects with words such as invoice, bank, password, booking or appointment (you can edit the list)

**YouTube:** replies, live streams, premieres and new uploads count as junk. Membership notices, playlists and other rare messages are kept. Likes on your comments are kept too, but when there are more than three, only the latest one stays.

No filter is perfect. Look through the list before you clean.

## Set it up

Do this once, on a computer. Each person sets up their own copy.

1. Open [script.google.com](https://script.google.com) and click **New project**.
2. Delete what is in `Code.gs`, then paste in this repository's `Code.gs`.
3. Click **+** next to Files, choose **HTML**, and name it `Index`. Replace its contents with this repository's `Index.html`.
4. Save, then click **Deploy > New deployment**. Click the gear and choose **Web app**.
5. Set **Execute as** to *Me* and **Who has access** to *Only myself*. Click **Deploy**.
6. Approve access. Google warns that the app isn't verified, because this is your own private copy. Read the code first if you like, then choose **Advanced** and continue.
7. Copy the web app link.

## Use it on your phone

Send yourself the link and open it while signed in to the same Google account.

- **iPhone or iPad:** in Safari, tap Share, then **Add to Home Screen**.
- **Samsung or other Android:** in the browser menu, tap **Add to Home screen**.

If you see an error and are signed in to several Google accounts, open the link in a private window and sign in only to the account you set it up with.

## Privacy

The code runs in your Google account, under your permission. It sends your mail nowhere else, and the author of this repository cannot see it. Google asks for full Gmail access because Apps Script requires it for moving mail to Trash.

To remove it, turn off the daily cleanup, delete the project at script.google.com, and remove its access at [myaccount.google.com/permissions](https://myaccount.google.com/permissions).

## Limits

- Checks up to 1,000 conversations per group each time. For a very full inbox, clean and search again.
- Google sets daily limits on scripts. If you reach one, continue the next day.
- Some work or school accounts block personal scripts.

## License

MIT
