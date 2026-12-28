# Prompt: have an AI agent build your Family Night

Copy everything in the box into a coding agent that can run commands on your computer (Claude Code, Codex, Cursor or similar). It asks you questions first, then does the work.

Have ready: about an hour, the laptop you will use on the night, and one phone to test with.

````text
Build and set up Family Night for my family, from start to finish, using this repository:
https://github.com/sherajdev/family-night

Clone it, then read README.md, AGENTS.md, content/GAMES.md and docs/local-architecture.md before you do anything else. AGENTS.md has the commands and safety rules. Follow them.

Assume I am not technical. Use plain words, run the commands yourself, and tell me exactly what to click when only I can do something.

STEP 1: INTERVIEW ME
Ask these in small groups, a few at a time, and wait for my answers. Suggest a default for each so I can just say "yes". Skip anything I have already told you.

A. How to run it
1. Hosted or local?
   - Hosted: free Supabase and Cloudflare accounts, ready to set up now, phones join over the internet.
   - Local: runs only on my laptop, no accounts. This version is designed but not built, so you would write it first. It takes longer and needs more testing.
   Recommend one based on my answers.
2. What computer will run it (Windows, Mac or Linux), and how will it connect to the TV?
3. When is the event? If it is within two days, recommend hosted.

B. The event
4. What should the evening be called, and who are the hosts?
5. What is the plan for the evening, in order?
6. How many teams, and who is in each? First names or nicknames are enough. Are there young children?

C. The games
7. Which sample quiz rounds should stay: Kids Movies, 2026 Highlights, Singapore Fun, Around the World?
8. What new rounds would we enjoy? Ask about our country, languages, faith, hobbies, films and music, and anything to avoid.
9. For the Family round, help me write 5 to 10 questions. Prompt me with ideas: funny habits, favourite foods, holidays, who said what, old stories. Ask me for the right answer and believable wrong ones.
10. Do I want my own photos in picture guess, or the samples? Do I have a video from an earlier family night?

D. Privacy
11. Where should my personalised copy live: only on this computer, or in a private GitHub repository? Never a public one.

Then show me a short summary of my choices and your plan, including any account you will create something in and any cost. Wait for my "go" before you continue.

STEP 2: BUILD
If I chose hosted:
- Follow AGENTS.md sections 1 to 4. Pause when I need to sign in.

If I chose local:
- Build it from docs/local-architecture.md, in its build order. Keep the hosted version working.
- Use Node's built-in modules only, with nothing to install, unless you explain why and I agree.
- Every rule under "Rules that must carry over" must hold. Write tests for them: answers stay hidden until reveal, the server controls time and scores, one answer per team, and the passcode is required for host actions.
- Read the SQL functions in supabase/migrations/ in number order and match their behaviour. Later files replace functions from earlier ones.
- Make starting it one command that prints the address and QR code for phones.
- Write down the start command, and how to stop it, in a file called START-HERE.md.

For both:
- Put my event name, hosts, schedule, teams and questions into the app. Search the code for places that still show the sample names or title.
- Check every trivia answer you write against a reliable source. If you cannot confirm one, leave it out and tell me.
- Do not change my family facts. Ask me if something is unclear.
- Do not ask me to paste passwords or secret keys into this chat. Have me set them as environment variables.

STEP 3: TEST
1. Run the content check and the simulated game. Fix any failure and run it again.
2. Walk me through a real test: sign in as host, create a game, join from my phone, answer two questions, and show the scoreboard, podium and picture guess on the TV.
3. Ask me what looked or felt wrong, and fix it.
Do not tell me something works unless you tested it.

STEP 4: HAND OVER
Give me one short page with:
- the host address and the phone address, or the start command
- how to run the evening, step by step
- a checklist for the day before
- what to do if the Wi-Fi, sound or TV fails
- how to delete our photos and data afterwards
- anything you could not test

Start now with the Step 1 questions, group A.
````

## Shorter version

If your agent already has the repository open:

```text
Read PROMPT.md and do what the prompt in it says. Start by asking me the group A questions.
```
