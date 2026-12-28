# Deployment (sirf browser)
## 1. GitHub
1. ZIP extract karein. `carrom-club` folder kholein, jahan package.json nazar aaye.
2. github.com > New repository > `carrom-game` > Private > Create.
3. "uploading an existing file" > folder ke ANDAR ki saari cheezein (src aur supabase folders bhi) drag karein > Commit.
4. Check: package.json repo ke pehle page par ho.
## 2. Supabase
1. supabase.com > New project > naam, database password, qareebi region > Create.
2. SQL Editor > New query > `supabase-setup.sql` ka poora text paste > Run. "Success" aana chahiye.
3. Table Editor mein rooms, room_players, chat_messages check karein.
4. Authentication > Sign In / Providers > "Allow anonymous sign-ins" ON > Save. (CAPTCHA OFF rakhein, app abhi support nahi karti.)
5. Realtime > Settings: "Allow public access" OFF kar sakte hain (app private channels use karti hai).
6. Project Settings > API Keys: Project URL aur publishable (ya anon) key copy karein.
Edge Functions ki zaroorat nahi.
## 3. Vercel
1. vercel.com > GitHub se login > Add New > Project > Import.
2. Preset Vite, Root Directory `./`.
3. Environment Variables:

| Name | Value | Kahan se |
|---|---|---|
| VITE_SUPABASE_URL | Project URL | Supabase API settings |
| VITE_SUPABASE_PUBLISHABLE_KEY | publishable/anon key | Supabase API Keys |

4. Deploy. Variables baad mein add karein to Redeploy zaroori hai.
service_role / secret key kabhi na daalein.
## 4. Test
1. Create room > Invite friends > link doosre phone par kholein > Join.
2. Start > dono taraf se shot, score aur turn check karein.
3. Chat, emoji, page refresh, rematch check karein. Phir 4 logon se 2v2.
## 5. Masle
- "Online play is not set up": variables missing, add karke Redeploy.
- "Guest sign-in failed": anonymous sign-ins ON karein.
- "Could not open the room": SQL dobara run karein, URL/key check karein.
- "Connecting..." atka rahe: SQL ke realtime policies run huay hon; page refresh karein.
- "Room full / already started": naya room banayein.
- Build fail: package.json root par hai? Vercel ka error log bhejein.
- White screen: URL mein typo check karein, hard refresh karein.
- Link 404: vercel.json upload hua hai ya nahi.
## Update (agar purana version pehle deploy kiya hai)
1. Supabase SQL Editor mein nayi `supabase-setup.sql` dobara Run karein.
2. GitHub par saari nayi files upload karke Commit karein. Vercel khud redeploy karega.
3. `src/pages/Lobby.jsx` ya `Game.jsx` repo mein hon to delete kar dein.
