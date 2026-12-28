# Family Night: all games, questions and answers

This one file holds everything the games use. Edit it, then push it to the live app:

```bash
HOST_PASS=your-host-passcode node scripts/sync-content.mjs          # check, then upload
HOST_PASS=your-host-passcode node scripts/sync-content.mjs --dry    # check only, upload nothing
```

Syncing replaces all quiz questions with the ones below and ends any open game, so create a new game on the host screen afterwards. Don't sync during the party. Photos are uploaded in the app; a quiz question keeps its photo as long as its text stays the same.

Format rules (the script reads these, so keep the shape):

- Quiz questions are numbered lines under `### Round: <name>`. Rounds play in the order they appear here.
- Under a round heading you can add `theme: <name>` to pick the round's look and music: `kids-movies`, `tamil-hindi`, `islamic`, `family` or `general`. Without it the round name decides (Kids Movies, Tamil/Hindi, Islamic, Family), and anything else uses `general`.
- Put `(off)` at the start of a question to keep it but skip it in games.
- Answers are `- [x]` (right answer, exactly one) and `- [ ]` (wrong), 2 to 4 of them.
- The last line of a question is `- timer: 20s · points: 1000`. Timer: 10, 15, 20, 30, 45 or 60. Points: 0, 500, 1000 or 2000.

## Schedule

Shown once when everyone arrives. No times on purpose.

1. Snacks
2. Games
3. Dinner
4. Dessert
5. Home sweet home

## Quiz

Kahoot-style. One phone per team. Faster right answers score more (50 to 100% of the points).

### Round: Kids Movies

theme: kids-movies

1. In Toy Story 5, what is Lilypad?
   - [ ] A talking frog puppet
   - [x] A frog-themed tablet
   - [ ] A robot dog
   - [ ] A pond fairy
   - timer: 20s · points: 1000

2. Which plumber starred in a Galaxy movie in 2026?
   - [ ] Luigi
   - [ ] Wario
   - [x] Mario
   - [ ] Sonic
   - timer: 15s · points: 1000

3. Which film won the Oscar for Best Animated Feature in March 2026?
   - [ ] Zootopia 2
   - [x] KPop Demon Hunters
   - [ ] Elio
   - [ ] Arco
   - timer: 20s · points: 1000

4. What is the snowman called in Frozen?
   - [x] Olaf
   - [ ] Sven
   - [ ] Kristoff
   - [ ] Hans
   - timer: 15s · points: 1000

5. Which movie has a clownfish looking for his son?
   - [ ] Shark Tale
   - [x] Finding Nemo
   - [ ] Moana
   - [ ] The Little Mermaid
   - timer: 20s · points: 1000

### Round: 2026 Highlights

theme: general

1. Which country won the FIFA World Cup 2026?
   - [ ] Argentina
   - [ ] France
   - [x] Spain
   - [ ] Brazil
   - timer: 20s · points: 1000

2. Which three countries hosted the FIFA World Cup 2026?
   - [x] USA, Canada and Mexico
   - [ ] Spain, Portugal and Morocco
   - [ ] USA, Mexico and Brazil
   - [ ] Canada, USA and England
   - timer: 20s · points: 1000

3. Which animals were the mascots of the Milan Cortina Winter Olympics?
   - [ ] Pandas
   - [x] Stoats
   - [ ] Foxes
   - [ ] Penguins
   - timer: 20s · points: 1000

4. Which country topped the medal table at the 2026 Winter Olympics?
   - [ ] USA
   - [ ] Germany
   - [x] Norway
   - [ ] Italy
   - timer: 20s · points: 1000

5. How many astronauts flew around the Moon on Artemis II?
   - [ ] 2
   - [ ] 3
   - [x] 4
   - [ ] 6
   - timer: 20s · points: 1000

6. Which country won the Eurovision Song Contest 2026?
   - [ ] Sweden
   - [ ] Australia
   - [x] Bulgaria
   - [ ] Italy
   - timer: 20s · points: 1000

7. Whose album won Album of the Year at the 2026 Grammys?
   - [ ] Taylor Swift
   - [x] Bad Bunny
   - [ ] Billie Eilish
   - [ ] Lady Gaga
   - timer: 20s · points: 1000

8. Which film won Best Picture at the 2026 Oscars?
   - [ ] Sinners
   - [ ] Hamnet
   - [x] One Battle After Another
   - [ ] Marty Supreme
   - timer: 20s · points: 1000

### Round: Singapore Fun

theme: general

1. What is the Merlion?
   - [ ] A lion with wings
   - [x] Half lion, half fish
   - [ ] Half dragon, half fish
   - [ ] A lion with two tails
   - timer: 20s · points: 1000

2. Which birthday did Singapore celebrate on National Day 2026?
   - [ ] 50th
   - [ ] 60th
   - [x] 61st
   - [ ] 70th
   - timer: 20s · points: 1000

3. What is the national flower of Singapore?
   - [ ] Hibiscus
   - [x] Vanda Miss Joaquim orchid
   - [ ] Frangipani
   - [ ] Lotus
   - timer: 20s · points: 1000

4. Which fruit is banned on the MRT?
   - [ ] Mango
   - [ ] Banana
   - [x] Durian
   - [ ] Rambutan
   - timer: 15s · points: 1000

5. What falls from the roof inside Jewel Changi Airport?
   - [ ] Snow
   - [x] A giant indoor waterfall
   - [ ] Confetti
   - [ ] Bubbles
   - timer: 20s · points: 1000

6. "Singapura" comes from Sanskrit words meaning what?
   - [x] Lion City
   - [ ] Island of Pearls
   - [ ] Harbour Town
   - [ ] Tiger Hill
   - timer: 20s · points: 1000

7. What do Singaporeans often do to "chope" a hawker centre seat?
   - [ ] Ring a bell
   - [x] Leave a tissue packet on the table
   - [ ] Put up a flag
   - [ ] Draw on the table
   - timer: 20s · points: 1000

### Round: Around the World

theme: general

1. Which is the largest ocean?
   - [ ] Atlantic
   - [ ] Indian
   - [x] Pacific
   - [ ] Arctic
   - timer: 20s · points: 1000

2. Which animal is the tallest on land?
   - [ ] Elephant
   - [x] Giraffe
   - [ ] Camel
   - [ ] Ostrich
   - timer: 15s · points: 1000

3. In which country is the Taj Mahal?
   - [x] India
   - [ ] Egypt
   - [ ] Turkey
   - [ ] Iran
   - timer: 20s · points: 1000

4. How many continents are there in the usual seven-continent model?
   - [ ] 5
   - [ ] 6
   - [x] 7
   - [ ] 8
   - timer: 15s · points: 1000

### Round: Family

theme: family

1. (Example, edit me) What is Grandpa Leo's favourite food?
   - [ ] Fried rice
   - [x] Noodle soup
   - [ ] Pizza
   - [ ] Curry
   - timer: 20s · points: 1000

2. (Example, edit me) Who makes the loudest laugh in our family?
   - [x] Aunty Mei
   - [ ] Uncle Sam
   - [ ] Mia
   - [ ] Noah
   - timer: 20s · points: 1000

## Picture guess

Host screen only. Photos start hidden behind tiles (or a blur) and are revealed step by step; teams shout the answer and the host awards points.
Sample photos are in content/pictures/ (upload them with `node scripts/load-pictures.mjs`), or add your own in the app (Picture guess → Manage photos). Each line below is matched to the uploaded photos in order: line 1 sets the 1st photo's type and answer, and so on.
Format: `<number>. <Who|What|Where|When> — <answer>`, or for your own question `<number>. Custom: <question> — <answer>`
(e.g. `4. When — Grandma's 60th birthday` or `5. Custom: How old was Mia here? — 3`)

1. Who — Albert Einstein, aged three
2. What — Durian
3. Where — The Merlion, Singapore
4. When — 1969, the first Moon landing
5. Custom: Which country is this in? — India (the Taj Mahal)

## Team builder

Not synced. Teams are built on the host laptop (Team builder → Load family list) and saved there. Each team also types its own name on its phone when it joins the quiz.
