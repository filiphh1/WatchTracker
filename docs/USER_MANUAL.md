# WatchTracker — user manual

WatchTracker keeps track of the movies and TV shows you have watched, are watching and want to watch — down to single
episodes — and tells you when something new comes out. This guide is for the people who **use** the app; installing
it is covered in [INSTALL.md](INSTALL.md).

## 1. Getting started

### Install it on your phone
1. Open the address you were given (e.g. `https://192.168.1.50:3444`) in **Safari** on iPhone/iPad or **Chrome** on
   Android.
2. iPhone: **Share → Add to Home Screen → Add**. Android: menu **⋮ → Install app**.
3. From now on open WatchTracker from its Home Screen icon. It opens full-screen like a normal app.

### Create your account
1. Tap **Create an account**, choose a username (3–30 letters, digits, `.`, `-`, `_`), enter your e-mail and a password
   of at least 8 characters.
2. Open the e-mail *"Confirm your WatchTracker e-mail address"* and tap **Confirm e-mail** (valid for 48 hours).
   No e-mail? Check the spam folder, or try to log in — the app offers to send it again.
3. Log in with your username **or** e-mail. You stay logged in on that device (for a year, as long as you use it).

### Forgot your password?
On the log-in page tap **Forgot your password?**, enter your e-mail, and open the link in the e-mail within an hour.
After choosing a new password **all your devices are logged out** for safety — log in again with the new password.

## 2. The four tabs

| Tab | What it is for |
| --- | --- |
| **Home** (house) | Search the worldwide catalogue; recommendations when you are not searching |
| **Shows** (TV) | Your shows: **Watch List**, **Watched**, **Upcoming** |
| **Movies** (clapperboard) | Your movies: **Watch List**, **Watched**, **Upcoming** |
| **Profile** (person) | Account, picture, notifications, universes, import/export, log out |

## 3. Finding a title

Type in the search box on **Home**; results appear after a short pause (movies and shows only). Tap a poster to open
its page full screen (the round arrow at the top goes back):

* poster, title, year, rating (star), length, genres and description;
* **Trailer** opens the trailer on YouTube;
* for movies, **More in … Collection** shows the other films of the franchise (oldest first);
* **More in …** rows show titles from your own universes (see §7).

## 4. Your lists

Tapping a title in **Shows** or **Movies** opens it as a **card** over the list instead (85 % of the screen). Scroll
inside the card and it grows to full screen; drag the handle at the top down, tap ✕, tap outside it or press Esc to
close it.

### Adding and marking as watched
The big button on a title's page changes as you go:

| You see | Tapping it |
| --- | --- |
| **Add to list** | puts the title on your **Watch List** |
| **Mark as watched** | movie: moves it to **Watched**; show: ticks every episode that has aired |
| **Watched** (green, with a tick — tap to undo) | puts it back on the Watch List (for a show it unticks all episodes — the app asks first) |

In the lists you can do the same with the **circle** on the right of each row: empty circle = mark as watched,
green circle with a tick = undo.

### Removing
* **Swipe a row to the left** and tap the red **Delete** (on a computer: press Tab until the Delete button is focused).
* Or tap **Remove from list** on the title's page (under the Trailer button).

Removing a movie shows **Undo** for a few seconds. Removing a show asks first, because its episode progress is deleted
as well.

### How the lists are sorted
* **Watch List (shows):** the show you ticked an episode of most recently comes first, then the others with the one
  you are closest to finishing first, each with *"N episodes left"*.
* **Watch List (movies):** most recently added first.
* **Watched:** most recently **finished** first (the date itself is not shown).
* **Upcoming:** next episode or release date, soonest first, with the number of days left on the right (*Today*, *1 day*, *5 days*).
  Shows appear even if you have finished them — a new season is news. Movies appear only while they are on your Watch
  List.

## 5. Episodes and seasons

Open a show that is on your list. Under **Episodes** every season is listed (specials are left out). The first season
with episodes you have not seen yet is open.

* Tap an episode's **circle** to tick or untick it. The change is shown immediately.
* Tap a **season name** to open or close it.
* The **circle next to a season** ticks every aired episode of that season at once; tap it again (green) to untick the
  whole season.
* Episodes that have not aired yet are greyed out with their date, and cannot be ticked.

**A show counts as watched when every episode that has aired is ticked.** It moves to **Watched** by itself — and back
to the **Watch List** by itself when a new episode comes out (checked when you open your lists and every night).
"Aired" means: the air date is today or earlier in the time zone of your server.

## 6. Using several devices

Use WatchTracker on your phone and your laptop at the same time: a change on one appears on the other within a second,
without reloading. If the connection drops, a yellow bar *"Connection lost — reconnecting…"* appears; everything is
refreshed when it is back.

Each device remembers your last lists, so they appear immediately when you open the app and are refreshed a moment
later. Logging out removes them from the device.

## 7. Universes

Some stories span several shows and movies that TMDB does not link — e.g. *Breaking Bad*, *Better Call Saul* and
*El Camino*. A **universe** is your own group of such titles.

* **Profile → Universes:** type a name and tap **Create**; then search inside the universe and tap a result to add it;
  tap **✕** on a title to remove it; **Delete universe** removes
  only the group (the titles stay on your lists).
* Every member's page then shows **More in &lt;universe&gt;** with the others.

Your universes are private: other people on the same server do not see them.

## 8. Pictures

* **Profile → Profile picture:** upload a JPEG, PNG or WebP (up to 5 MB). It is cropped to a square.

Pictures are only visible to you. Location and camera information inside photos is removed when you upload them.

## 9. Notifications

**Profile → Notifications**

1. Tap **Enable notifications on this device** and allow notifications.
   *iPhone/iPad:* this only works in the app opened from the **Home Screen** (iOS 16.4 or newer).
2. Choose what you want to hear about:
   * **New episodes of my shows** — on the day an episode airs;
   * **Releases of movies on my watch list** — on release day;
   * **New sequels and prequels of my movies** — when a new film is added to the series of a movie you track, and
     again when it comes out;
   * **Weekly e-mail with what is coming up** — every Monday morning, the next 7 days (only sent when there is
     something to report).
3. **Send a test notification** checks that it works. Repeat step 1 on every device you want notified.

Notifications arrive at a random moment **between 09:00 and 21:00**, never at night: an episode that airs at midnight
reaches you sometime during that day. Each episode, release or sequel is announced once. If the server was off for a
while, missed announcements from the last two days are sent when it is back.

**Adding a sequel straight from the notification:** on Android and on computers, long-press or expand the
notification and tap **Add to Watch List**. On iPhone, notifications cannot have buttons: tap the notification and the
app asks **"Add … to your Watch List?"**.

## 10. Recommendations

When the search box on Home is empty you see **Movies you might like** and **Shows you might like**, based on what
you have watched and want to watch, in the languages you usually watch. Tap **🔄 More recommendations** for a new mix.
With an empty library you see what is popular this week instead.

## 11. Import and export

**Profile → Import / Export**

* **⬇ Export my library (CSV)** downloads everything — titles, status and the episodes you have ticked. Keep it as a
  backup; it can be imported again (also into another account or another WatchTracker).
* **⬆ Import a CSV file** adds titles from a file (e.g. from a spreadsheet or another app). The first line must name the
  columns. Example:

  ```csv
  title,type,status,year
  Breaking Bad,tv,watched,
  Dune,movie,watchlist,2021
  "Crouching Tiger, Hidden Dragon",Movie,Watched,2000
  ```

  `type` is `movie` or `tv`, `status` is `watched` or `watchlist` — capital letters are fine. `year` helps when several
  titles have the same name. Afterwards you see how many titles were imported, which were already on your lists, and
  which lines could not be matched (add the year, or the TMDB number in a `tmdb_id` column, and import those again).
  Importing the same file twice does not create doubles.

## 12. Your account

**Profile:** change your username, e-mail (you will have to confirm the new address; your old address gets a notice)
or password (your other devices are logged out). **Log out** ends the session on this device.

## 13. Problems?

| Problem | What to do |
| --- | --- |
| No confirmation or reset e-mail | Check spam; ask again from the log-in page; ask the person who runs the server to check the e-mail settings |
| "This link is invalid or has expired" | Links work once and expire (48 h / 1 h): request a new one |
| Search says the catalogue is not set up | The server's TMDB key is missing — tell the person who runs it |
| No "Enable notifications" button on iPhone | Open the app from the Home Screen icon, not in Safari; iOS 16.4+ |
| A show stays in Watched after a new episode | Pull up the Shows tab again; the status is re-checked whenever lists are opened |
| "Connection lost — reconnecting…" stays | Check Wi-Fi / VPN; the server might be restarting |

---

*This product uses the TMDB API but is not endorsed or certified by TMDB.*
