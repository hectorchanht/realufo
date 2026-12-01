// "Go deeper" affiliate picks: highly relevant books per topic AND per record.
// Picks carry `match` keywords mined from the archive's AI summaries —
// doc pages show the picks whose keywords hit the record's title/summary.
// Links are Amazon searches; set AMAZON_TAG to your Associates tag to earn
// commission (then the FTC disclosure in GoDeeper.tsx activates).
export const AMAZON_TAG = "realufo-20";

export interface AffiliatePick {
  title: string;
  creator: string;
  blurb: string; // why this book matters HERE — the click driver
  query: string; // Amazon search query (fallback when asin is absent)
  asin?: string; // direct product link: amazon.com/dp/<asin> — preferred
  match?: string[]; // keywords (lowercase) matched against record title+summary
  releaseOn?: string; // YYYY-MM-DD (UTC): a queued title, public from that day on
}

function amz(pick: AffiliatePick): string {
  const base = pick.asin
    ? `https://www.amazon.com/dp/${pick.asin}/`
    : `https://www.amazon.com/s?k=${encodeURIComponent(pick.query)}`;
  return AMAZON_TAG ? `${base}${pick.asin ? "?" : "&"}tag=${encodeURIComponent(AMAZON_TAG)}` : base;
}

export function affiliateUrl(pick: AffiliatePick): string {
  return amz(pick);
}

const PICKS: AffiliatePick[] = [
  {
    title: "The UFO Experience",
    creator: "J. Allen Hynek",
    blurb: "Written by Blue Book's own chief scientist — the astronomer who classified the very cases in this archive, and who went from skeptic to believer.",
    query: "The UFO Experience J Allen Hynek",
    asin: "1590033086",
    match: ["blue book", "hynek"],
  },
  {
    title: "The Hynek UFO Report",
    creator: "J. Allen Hynek",
    blurb: "A case-by-case walkthrough of hundreds of Blue Book files — the same incidents you're browsing, analyzed by the insider who read them all.",
    query: "Hynek UFO Report",
    asin: "1982187210",
    match: ["blue book"],
  },
  {
    title: "Project Blue Book Declassified",
    creator: "U.S. Air Force (official files)",
    blurb: "The complete official Blue Book files in book form — every status report 1952–1969, unfiltered, for the shelf.",
    query: "Project Blue Book Declassified book",
    match: ["blue book", "project sign", "grudge"],
  },
  {
    title: "The Coming of the Saucers",
    creator: "Kenneth Arnold",
    blurb: "By the pilot whose 1947 sighting coined 'flying saucer' — the origin story of every disc report in this collection.",
    query: "Coming of the Saucers Kenneth Arnold",
    asin: "1585092262",
    match: ["flying disc", "flying saucer", "kenneth arnold", "1947"],
  },
  {
    title: "Flying Saucers Are Real",
    creator: "Donald Keyhoe",
    blurb: "The 1950 bestseller by a Marine Corps major that forced the Air Force to answer for the saucer wave, using the same era's official files.",
    query: "Flying Saucers Are Real Donald Keyhoe",
    asin: "8986476010",
    match: ["flying disc", "flying saucer", "keyhoe"],
  },
  {
    title: "UFOs and Nukes",
    creator: "Robert Hastings",
    blurb: "40 years, 160+ military witnesses: the definitive investigation of UFOs over nuclear weapons sites — the incidents in this archive are its source material.",
    query: "UFOs and Nukes Robert Hastings",
    asin: "1544822197",
    match: ["nuclear", "oak ridge", "los alamos", "missile", "silo", "warhead"],
  },
  {
    title: "Skinwalkers at the Pentagon",
    creator: "Lacatski, Kelleher & Knapp",
    blurb: "By the creator of the Pentagon's secret AAWSAP program itself — the insider account of the program behind these documents.",
    query: "Skinwalkers at the Pentagon Lacatski",
    asin: "B09HR54GQF",
    match: ["aawsap", "dird", "aatip", "bigelow", "skinwalker"],
  },
  {
    title: "Imminent",
    creator: "Luis Elizondo",
    blurb: "By the former Pentagon UAP official whose testimony drove the congressional hearings — the insider story behind the push for disclosure.",
    query: "Imminent Luis Elizondo",
    asin: "0063235560",
    match: ["elizondo", "congress", "hearing", "uaptf", "aaro", "grusch"],
  },
  {
    title: "The FBI-CIA-UFO Connection",
    creator: "Bruce Maccabee",
    blurb: "A Navy physicist documents — from declassified files — how deeply the FBI and CIA tracked UFOs through the Cold War. The files you're reading are his evidence.",
    query: "FBI CIA UFO Connection Maccabee",
    asin: "1502317214",
    match: ["fbi", "62-hq-83894", "cia", "hoover"],
  },
  {
    title: "UFOs and the National Security State",
    creator: "Richard Dolan",
    blurb: "The definitive history of the intelligence community's 50-year entanglement with UFOs — CIA, NSA, and the cover apparatus behind the documents.",
    query: "UFOs and the National Security State Dolan",
    asin: "1571743170",
    match: ["cia", "nsa", "intelligence community", "national security"],
  },
  {
    title: "Inside The Black Vault",
    creator: "John Greenewald",
    blurb: "By the man behind the world's largest FOIA UFO archive — how he pried these very documents out of the government, and what he learned.",
    query: "Inside The Black Vault Greenewald",
    asin: "1538118378",
    match: ["foia", "black vault"],
  },
  {
    title: "UFO: The Inside Story",
    creator: "Garrett Graff",
    blurb: "A Pulitzer finalist traces the government's 80-year search — from Roswell to the UAP hearings — through declassified documents like these.",
    query: "UFO Inside Story Garrett Graff",
    asin: "1982196777",
    match: ["roswell", "congress", "disclosure"],
  },
  {
    title: "The Report on Unidentified Flying Objects",
    creator: "Edward J. Ruppelt",
    blurb: "The insider the shelf was missing: the Air Force captain who ran Project Blue Book 1951–1953 wrote the first serious account of the official investigation — Washington 1952, the Lubbock Lights, the Mantell crash.",
    query: "Report on Unidentified Flying Objects Ruppelt",
    match: ["ruppelt", "blue book", "project grudge", "project sign", "washington 1952"],
  },
  {
    title: "Passport to Magonia",
    creator: "Jacques Vallée",
    blurb: "Hynek's own protégé goes furthest of all: UFO landings read against a thousand years of fairy lore. The multidimensional hypothesis starts here — the strangest book on the shelf, and the most influential.",
    query: "Passport to Magonia Jacques Vallee",
    asin: "0987422480",
    match: ["vallee", "magonia", "folklore", "fairy"],
  },
  {
    title: "UFOs: Generals, Pilots, and Government Officials Go on the Record",
    creator: "Leslie Kean",
    blurb: "A New York Times bestseller by an investigative journalist: generals, pilots and officials — Tehran 1976, Belgium 1989, the Phoenix Lights — write their own chapters. The credibility cornerstone of the modern UAP era.",
    query: "UFOs Generals Pilots Government Officials Go on the Record Leslie Kean",
    asin: "0307717089",
    match: ["kean", "generals", "tehran", "belgium", "phoenix lights"],
  },
  {
    title: "Hunt for the Skinwalker",
    creator: "Colm Kelleher & George Knapp",
    blurb: "Before the Pentagon's $22 million program, there was the ranch: the NIDS science team's instrumented investigation of Skinwalker Ranch — the direct predecessor of AAWSAP, by two of the same authors.",
    query: "Hunt for the Skinwalker Kelleher Knapp",
    asin: "1416505210",
    match: ["skinwalker", "nids", "bigelow", "ranch"],
  },
  {
    title: "Crash at Corona",
    creator: "Stanton Friedman & Don Berliner",
    blurb: "The nuclear physicist who reopened Roswell and an aviation writer rebuild the 1947 Corona crash from once-classified documents and debris-handler testimony. The definitive Roswell investigation.",
    query: "Crash at Corona Friedman Berliner",
    asin: "1605209392",
    match: ["roswell", "corona", "friedman", "debris", "retrieval"],
  },
  {
    title: "Clear Intent",
    creator: "Lawrence Fawcett & Barry Greenwood",
    blurb: "The FOIA pioneers' book: hundreds of declassified pages prised out of the CIA, FBI and NSA in the 1970s–80s. The playbook for reading the very files in this archive.",
    query: "Clear Intent Fawcett Greenwood",
    match: ["foia", "fawcett", "greenwood", "citizens against ufo secrecy"],
  },
  {
    title: "Encounter in Rendlesham Forest",
    creator: "Nick Pope, John Burroughs & Jim Penniston",
    blurb: "Britain's Roswell, on the record: the MoD's former UFO-desk chief plus the two USAF airmen who walked into the forest in December 1980 — backed by formerly-classified documents.",
    query: "Encounter in Rendlesham Forest Pope Burroughs Penniston",
    asin: "1250038103",
    match: ["rendlesham", "halt", "bentwaters", "woodbridge"],
  },
  {
    title: "A.D. After Disclosure",
    creator: "Richard Dolan & Bryce Zabel",
    blurb: "The historian behind the National Security State series teams with a Hollywood screenwriter to game out the day after disclosure — government, science, religion, markets. The 'what happens next' book.",
    query: "A.D. After Disclosure Dolan Zabel",
    asin: "1601632223",
    match: ["disclosure", "dolan", "zabel"],
  },
  {
    title: "Witness to Roswell",
    creator: "Thomas Carey & Donald Schmitt",
    blurb: "The Roswell deep-dive by its two most persistent investigators — new witnesses, the debris trail, and a foreword by Apollo astronaut Edgar Mitchell. The follow-on for Crash at Corona readers.",
    query: "Witness to Roswell Carey Schmitt",
    asin: "1637480032",
    match: ["roswell", "carey", "schmitt", "marcel"],
  },
  {
    title: "The Day After Roswell",
    creator: "Philip Corso & William Birnes",
    blurb: "The wildest insider claim ever published: a Pentagon colonel says he seeded Roswell wreckage tech — integrated circuits, fiber optics, lasers — into American industry. A bestseller; read it skeptical.",
    query: "The Day After Roswell Corso",
    asin: "067101756X",
    match: ["corso", "roswell", "reverse engineering", "day after roswell"],
  },
  {
    title: "Abduction: Human Encounters with Aliens",
    creator: "John E. Mack",
    blurb: "A Harvard psychiatrist and Pulitzer winner puts his career on the line for 60+ experiencers — the clinical counterweight to every 'it's all bunk' memo in this archive.",
    query: "Abduction Human Encounters with Aliens John Mack",
    asin: "1416575804",
    match: ["abduction", "mack", "experiencers", "harvard"],
  },
  {
    title: "Communion",
    creator: "Whitley Strieber",
    blurb: "The 1987 bestseller that put the abduction experience on the map, by the horror novelist who lived it. Love it or doubt it — it's the book every case file gets compared against.",
    query: "Communion Whitley Strieber",
    asin: "0061474185",
    match: ["communion", "strieber", "abduction"],
  },
  {
    title: "Night Siege",
    creator: "J. Allen Hynek, Philip Imbrogno & Bob Pratt",
    blurb: "7,000+ sightings of silent boomerang craft over New York and Connecticut, 1982–86 — investigated by Hynek himself. The mass-sighting classic for the triangle files.",
    query: "Night Siege Hudson Valley UFO Hynek Imbrogno",
    asin: "B0036DD2LC",
    match: ["hudson valley", "triangle", "boomerang", "imbrogno"],
  },
  {
    title: "The Interrupted Journey",
    creator: "John G. Fuller",
    blurb: "September 1961, New Hampshire: the first abduction book, built from the Hills' hypnosis transcripts — and they filed a contemporaneous Air Force report. Where the modern abduction story starts.",
    query: "The Interrupted Journey John Fuller Betty Barney Hill",
    asin: "0285624504",
    match: ["hill", "betty", "barney", "abduction"],
  },
  {
    title: "Fire in the Sky",
    creator: "Travis Walton",
    blurb: "November 1975, Arizona: six loggers watch Walton taken, polygraphs all round, five days gone. The abduction case with the most witnesses — and a Hollywood film.",
    query: "Fire in the Sky Travis Walton",
    asin: "1569247102",
    match: ["walton", "heber", "snowflake", "apache-sitgreaves"],
  },
  {
    title: "Mirage Men",
    creator: "Mark Pilkington",
    blurb: "The uncomfortable one: a journalist argues US intel promoted crashed-saucer stories — Bennewitz, Dulce, AFOSI's Richard Doty — as cover for classified programs. Read it alongside the cover-up histories.",
    query: "Mirage Men Mark Pilkington",
    asin: "1845298578",
    match: ["disinformation", "bennewitz", "dulce", "doty"],
  },
  {
    title: "Area 51",
    creator: "Annie Jacobsen",
    blurb: "The declassified history of Groom Lake — U-2, OXCART, Have Blue — plus the book's notorious claim that Roswell was a Soviet hoax. Essential context, controversial ending.",
    query: "Area 51 Annie Jacobsen",
    asin: "0316202304",
    match: ["area 51", "groom lake", "roswell"],
  },
  {
    title: "Phenomena",
    creator: "Annie Jacobsen",
    blurb: "Forty years of CIA, DIA and Army remote-viewing and parapsychology — the Stargate Project, SRI, Puthoff and Targ — built entirely from declassified documents.",
    query: "Phenomena Annie Jacobsen",
    asin: "0316349364",
    match: ["remote viewing", "stargate", "psychic", "esp"],
  },
  {
    title: "American Cosmic",
    creator: "D. W. Pasulka",
    blurb: "A religion professor's field study of the modern UFO belief system — Silicon Valley contactee networks, the To the Stars milieu, Vallée and Garry Nolan as informants. The AATIP era, anthropologized.",
    query: "American Cosmic D W Pasulka",
    asin: "019069288X",
    match: ["aatip", "uap", "disclosure", "to the stars"],
  },
  {
    title: "Top Secret/Majic",
    creator: "Stanton T. Friedman",
    blurb: "The physicist's 21-year investigation of the MJ-12 documents — Truman's alleged 1947 secret UFO group and the Roswell paper trail. The pro-MJ-12 case at its strongest.",
    query: "Top Secret Majic Stanton Friedman",
    asin: "B0CH83SR9V",
    match: ["majestic 12", "mj-12", "roswell", "truman"],
  },
  {
    title: "The Majestic Documents",
    creator: "Robert M. Wood & Ryan S. Wood",
    blurb: "The leaked documents themselves, compiled: the SOM1-01 recovery manual, the Interplanetary Phenomenon Unit report, the Einstein–Oppenheimer memo. Primary sources for the MJ-12 debate.",
    query: "The Majestic Documents Wood",
    asin: "B002P26AJG",
    match: ["majestic 12", "som1-01", "interplanetary phenomenon unit", "mj-12"],
  },
  {
    title: "Dark Object",
    creator: "Don Ledger & Chris Styles",
    blurb: "October 1967, Shag Harbour, Nova Scotia: three RCMP officers watch it go down, the Navy dives for it, the official file calls it a UFO. The world's only government-documented UFO crash — Canada's Roswell.",
    query: "Dark Object Ledger Styles Shag Harbour",
    match: ["shag harbour", "nova scotia", "canada", "1967"],
  },
  {
    title: "Need to Know",
    creator: "Timothy Good",
    blurb: "Good's dossier of military-intelligence insider testimonies and declassified documents — carrier encounters, the Hillenkoetter quote, and how the services really handled UFOs.",
    query: "Need to Know Timothy Good UFOs military intelligence",
    match: ["need to know", "good", "military", "intelligence"],
  },
  {
    title: "Intruders",
    creator: "Budd Hopkins",
    blurb: "The New York Times bestseller that mainstreamed the abduction narrative — the Kathie Davis Indiana case, missing time, the hybrid-breeding theme. Dedicated to J. Allen Hynek; spawned the 1992 CBS miniseries.",
    query: "Intruders Budd Hopkins",
    asin: "0345346335",
    match: ["abduction", "hopkins", "missing time", "copley"],
  },
  {
    title: "Faded Giant",
    creator: "Robert Salas",
    blurb: "March 1967, Malmstrom AFB: Salas sat the Oscar Flight capsule while UFOs shut down 10 Minuteman missiles overhead. The firsthand account behind the archive's nuclear-sites files.",
    query: "Faded Giant Robert Salas",
    asin: "1419603418",
    match: ["malmstrom", "missile", "oscar flight", "salas", "1967"],
  },
  {
    title: "The Andreasson Affair",
    creator: "Raymond E. Fowler",
    blurb: "A 12-month CUFOS investigation of Betty Andreasson's 1967 Massachusetts abduction — hypnosis transcripts, lie-detector tests, her own drawings. The best-documented close encounter of the fourth kind of its era.",
    query: "The Andreasson Affair Raymond Fowler",
    asin: "1601633467",
    match: ["andreasson", "betty", "abduction", "ce-iv", "fowler"],
  },
  {
    title: "Missing Time",
    creator: "Budd Hopkins",
    blurb: "The book that coined 'missing time' as the common thread of abduction reports — seven experiencers under hypnosis. The clinical foundation Hopkins, Jacobs and Mack all built on.",
    query: "Missing Time Budd Hopkins",
    asin: "0345353358",
    match: ["missing time", "hopkins", "hypnosis", "abduction"],
  },
  {
    title: "The Threat",
    creator: "David M. Jacobs",
    blurb: "Temple historian Jacobs' 700+ regression interviews argue a covert hybrid-breeding agenda aimed at domination — the darkest academic reading of the abduction files, and the counterweight to Mack.",
    query: "The Threat David Jacobs",
    asin: "0684848139",
    match: ["jacobs", "hybrids", "threat", "abduction", "roper"],
  },
  {
    title: "Passport to the Cosmos",
    creator: "John E. Mack",
    blurb: "Mack's follow-up to Abduction — the Harvard psychiatrist's case that the phenomenon demands a new science of human experience. He survived a Harvard inquiry into his methods.",
    query: "Passport to the Cosmos John Mack",
    asin: "0609805576",
    match: ["mack", "cosmos", "experiencers", "harvard", "transformation"],
  },
  {
    title: "In Plain Sight",
    creator: "Ross Coulthart",
    blurb: "Five-time Walkley winner Coulthart's investigation of the modern disclosure beat — the Wilson/Davis memos, crash-retrieval claims, Nat Kobitz's admission. The journalist's entry point to the UAP era.",
    query: "In Plain Sight Ross Coulthart",
    asin: "B09B7ZJ9TP",
    match: ["coulthart", "disclosure", "wilson", "crash retrieval", "uap"],
  },
  {
    title: "Encounters",
    creator: "D. W. Pasulka",
    blurb: "Pasulka's follow-up to American Cosmic — experiencers, the Trinity crash material, AI-as-intelligence, and the UFO-as-religion thesis extended into the disclosure era.",
    query: "Encounters D W Pasulka",
    asin: "1250879566",
    match: ["pasulka", "encounters", "nonhuman", "trinity", "experiencers"],
  },
  {
    title: "Pascagoula",
    creator: "Calvin Parker",
    blurb: "October 1973, Mississippi: Parker's firsthand account of the abduction that turned skeptical deputies into believers — includes his full hypnotic-regression transcript with the late Budd Hopkins.",
    query: "Pascagoula Calvin Parker",
    asin: "198299584X",
    match: ["pascagoula", "hickson", "parker", "1973", "mississippi"],
  },
  {
    title: "The Invisible College",
    creator: "Jacques Vallée",
    blurb: "Vallée's 'control system' hypothesis — UFO encounters as a belief-manipulation mechanism operating across history. Written out of his Project Blue Book years alongside Hynek.",
    query: "The Invisible College Jacques Vallee",
    asin: "1938398513",
    match: ["vallee", "invisible college", "control system", "hynek"],
  },
  {
    title: "The Aztec UFO Incident",
    creator: "Scott & Suzanne Ramsey",
    blurb: "The Ramseys' case for the alleged 1948 Aztec, New Mexico saucer recovery — declassified documents, eyewitness interviews, and the Frank Scully story revisited with new evidence. Preface by Stanton Friedman.",
    query: "The Aztec UFO Incident Ramsey",
    asin: "1632650010",
    match: ["aztec", "crash", "new mexico", "1948", "scully"],
  },
  {
    title: "Socorro 'Saucer'",
    creator: "Ray Stanford",
    blurb: "April 1964, Lonnie Zamora's landing — Stanford's account, including his claim that NASA-Goddard scientists suppressed metal-fragment test results at the intelligence community's behest. He arrived at the site alongside Hynek.",
    query: "Socorro Saucer Ray Stanford",
    asin: "0917092007",
    match: ["socorro", "zamora", "1964", "landing", "pentagon"],
  },
  {
    title: "The Braxton County Monster",
    creator: "Frank C. Feschino Jr.",
    blurb: "September 1952, Flatwoods, West Virginia — tied to the Washington DC saucer swarms of July 1952, Project Blue Book, and Ruppelt's investigation. The deep dive on the Flatwoods Monster.",
    query: "The Braxton County Monster Feschino",
    asin: "0578128837",
    match: ["flatwoods", "braxton", "1952", "monster", "west virginia"],
  },
  {
    title: "🎧 Dimensions (Audiobook)",
    creator: "Jacques Vallée · narrated by Michael Hacker",
    blurb: "Vallée's landmark 1988 book arguing the ET hypothesis 'is simply not strange enough' — centuries of encounters reexamined through an interdimensional lens. A foundation text of serious ufology, in audio.",
    query: "Dimensions Jacques Vallee audiobook",
    asin: "B09BK93VZC",
    match: ["vallee", "dimensions", "alien contact", "interdimensional"],
  },
  {
    title: "🎧 Operation Trojan Horse (Audiobook)",
    creator: "John A. Keel · narrated by Michael Hacker",
    blurb: "Keel's 1970 classic that shredded the nuts-and-bolts ET hypothesis, linking UFOs to paranormal and folkloric phenomena across history. The book that introduced the 'ultraterrestrial' concept.",
    query: "Operation Trojan Horse John Keel audiobook",
    asin: "B07L5YSW96",
    match: ["keel", "trojan horse", "ultraterrestrial"],
  },
  {
    title: "🎧 The Mothman Prophecies (Audiobook)",
    creator: "John A. Keel · narrated by Craig Wasson",
    blurb: "Keel's firsthand investigation of the 1966–67 Point Pleasant events — Mothman sightings, UFO flaps, Men in Black, and the Silver Bridge collapse. The best-selling Keel title, basis for the 2002 film.",
    query: "The Mothman Prophecies John Keel audiobook",
    asin: "B00006JMD5",
    match: ["mothman", "point pleasant", "keel", "1966"],
  },
  {
    title: "🎧 Walking Among Us (Audiobook)",
    creator: "David M. Jacobs · narrated by Jeff Cummings",
    blurb: "Jacobs' follow-up to The Threat (on the print shelf): his claim that alien-human hybrids are integrating into everyday society, drawn from 1,150+ abduction events he investigated.",
    query: "Walking Among Us David Jacobs audiobook",
    asin: "B013FASEFO",
    match: ["jacobs", "abduction", "hybrids", "walking among us"],
  },
  {
    title: "🎧 Confrontations (Audiobook)",
    creator: "Jacques Vallée · narrated by Michael Hacker",
    blurb: "Vallée personally investigates 40 UFO cases worldwide, focusing on physical trace evidence — ground traces, burns, electromagnetic interference. The empirical core of his Alien Contact trilogy.",
    query: "Confrontations Jacques Vallee audiobook",
    asin: "B0BV5YZXXK",
    match: ["vallee", "confrontations", "trace evidence", "landing"],
  },
  {
    title: "🎧 1973 (Audiobook)",
    creator: "Philip Mantle with Kevin Randle",
    blurb: "The pivotal 1973 UFO wave — unprecedented landings, the Pascagoula abduction of Hickson and Parker, and the Coyne helicopter close encounter. Pairs with the shelf's Pascagoula pick.",
    query: "1973 Philip Mantle UFO audiobook",
    asin: "B0CJZK49B9",
    match: ["1973", "pascagoula", "coyne", "wave", "ufo wave"],
  },
  {
    title: "🎧 Forbidden Science 5 (Audiobook)",
    creator: "Jacques Vallée",
    blurb: "Ten years of Vallée's journals, 2000–2009 — partly drawn from classified research: the reframing of the phenomenon for the 21st century, the road to 'disclosure,' and how 9/11 set the field back.",
    query: "Forbidden Science 5 Jacques Vallee audiobook",
    asin: "B0H6GN4VFB",
    match: ["vallee", "forbidden science", "disclosure"],
  },
  {
    title: "🎧 Forbidden Science 6 (Audiobook)",
    creator: "Jacques Vallée · narrated by Michael Hacker",
    blurb: "The latest journal volume, 2010–2019 — why the highly classified project Vallée joined could never solve the mystery, plus field investigations across Brazil, Argentina, Europe, and Russia.",
    query: "Forbidden Science 6 Jacques Vallee audiobook",
    asin: "B0FGZCT7TV",
    match: ["vallee", "forbidden science", "brazil"],
  },
  {
    title: "🎧 UFO by Garrett Graff (Audiobook)",
    creator: "Garrett M. Graff · narrated by Jacques Roy",
    blurb: "Pulitzer finalist Graff's deeply reported history of the government's decades-long UFO quest, 1947 through AATIP. 'One of the rare books on the topic that manages to be both entertaining and factually grounded.' — WSJ",
    query: "UFO Garrett Graff audiobook",
    asin: "B0BW1ZC4V5",
    match: ["graff", "aatip", "government", "1947"],
  },
  {
    title: "🎧 The Eighth Tower (Audiobook)",
    creator: "John A. Keel · narrated by Michael Hacker",
    blurb: "Keel's darkest work — asks whether a single intelligent force stands behind UFOs, religious apparitions, ghosts, and occult phenomena alike. The full statement of his 'superspectrum' theory.",
    query: "The Eighth Tower John Keel audiobook",
    asin: "B07MTQRW1C",
    match: ["keel", "eighth tower", "ultraterrestrial", "superspectrum"],
  },
  {
    title: "🎬 The Program (2024)",
    creator: "James Fox",
    blurb: "Behind the congressional UAP hearings with high-level insiders, elected officials and whistleblowers on the alleged crash-retrieval program. The most current disclosure-era documentary.",
    query: "The Program James Fox documentary",
    asin: "B0DJB5P1WD",
    match: ["the program", "congress", "uap", "disclosure", "fox"],
  },
  {
    title: "🎬 The Phenomenon (2020)",
    creator: "James Fox · narrated by Peter Coyote",
    blurb: "70 years of sightings through the Pentagon-videos lens — Kenneth Arnold, Roswell, Ariel School, Westall, Rendlesham, plus Harry Reid saying 'most of it hasn't seen the light of day.'",
    query: "The Phenomenon James Fox documentary",
    match: ["phenomenon", "harry reid", "ariel", "westall", "rendlesham"],
  },
  {
    title: "🎬 Moment of Contact (2022)",
    creator: "James Fox",
    blurb: "The 1996 Varginha, Brazil incident — UFO crash, strange creatures, military cordon, and a policeman's mysterious death. Expanded edition with a Brazilian Air Force general and a neurosurgeon describing communication with a captured being.",
    query: "Moment of Contact James Fox documentary",
    asin: "B0FR356D2V",
    match: ["varginha", "brazil", "moment of contact", "1996"],
  },
  {
    title: "🎬 S4: The Bob Lazar Story (2026)",
    creator: "Luigi Vendittelli",
    blurb: "Lazar narrates his own story of reverse-engineering at S-4 near Area 51, with recreations and George Knapp interviews. Watch it, then read the archive's Area 51 files and decide for yourself.",
    query: "S4 Bob Lazar Story documentary",
    asin: "B0GL9JHLGW",
    match: ["lazar", "area 51", "s-4", "groom lake"],
  },
  {
    title: "🎬 Ariel Phenomenon (2022)",
    creator: "Randall Nickerson",
    blurb: "September 1994, Ruwa, Zimbabwe — 62 schoolchildren describe the same landed craft and beings. John Mack's interviews anchor this careful revisit of one of the most witnessed close encounters on record.",
    query: "Ariel Phenomenon documentary",
    match: ["ariel", "zimbabwe", "school", "1994", "mack"],
  },
  {
    title: "🎬 Hunt for the Skinwalker (2018)",
    creator: "Jeremy Corbell",
    blurb: "The scientific study of Skinwalker Ranch — Bigelow's NIDSci team, George Knapp, previously unreleased footage. Companion viewing for the archive's AAWSAP records; the book is already on this shelf.",
    query: "Hunt for the Skinwalker documentary",
    asin: "B07H5RJKXZ",
    match: ["skinwalker", "aawsap", "bigelow", "nids"],
  },
  {
    title: "🎬 The Nimitz Encounters (2019)",
    creator: "Dave Beaty",
    blurb: "The 2004 Tic Tac incident from the carrier deck — Fravor, Dietrich, and the Princeton crew walk through the encounters that reopened the Pentagon's UAP investigation.",
    query: "The Nimitz Encounters documentary",
    match: ["nimitz", "tic tac", "fravor", "2004", "aawsap"],
  },
];

// The daily schedule (Hector 2026-10-08: "Schedule to add 2 books per day").
// Draft-first: each title is researched and checked (author, year, edition via
// Open Library) and committed here with a release day, so the queue is reviewable
// in git before it goes out. The site shows a title from its releaseOn day (UTC)
// on — no cron to stall. Leave asin out unless verified on the Amazon page itself;
// the tagged search link is the honest fallback. Refill: append the next batch
// here + the matching rows in a new db/migrations file (worker/tests/shelf-queue.spec.ts
// keeps the two in step); .github/workflows/shelf-queue.yml opens an issue when
// fewer than 7 days are left.
export const PER_DAY = 2;
const QUEUED: AffiliatePick[] = [
  {
    title: "Scientific Study of Unidentified Flying Objects",
    creator: "Edward U. Condon (University of Colorado)",
    blurb: "The Condon Report: the Air Force–funded 1968 study whose verdict closed Project Blue Book in 1969 — while its own case chapters left a stubborn share of sightings unexplained. Read the conclusion, then the cases.",
    query: "Scientific Study of Unidentified Flying Objects Condon",
    match: ["condon", "university of colorado", "colorado project"],
    releaseOn: "2026-12-01",
  },
  {
    title: "The Roswell Report: Fact vs. Fiction in the New Mexico Desert",
    creator: "Headquarters, U.S. Air Force",
    blurb: "The Air Force's own 1995 answer to Roswell — Project Mogul balloons, declassified memos and interviews. The official case against the crash story, to weigh against the records here.",
    query: "The Roswell Report Fact vs Fiction Air Force",
    match: ["roswell", "mogul"],
    releaseOn: "2026-12-01",
  },
  {
    title: "UFOs and Government: A Historical Inquiry",
    creator: "Michael Swords & Robert Powell",
    blurb: "Historians trace how every agency handled the subject from the 1940s to the 1970s, footnoted to the same FOIA documents this archive holds — the most rigorous government history yet written.",
    query: "UFOs and Government A Historical Inquiry Swords Powell",
    match: ["robertson panel", "project sign", "estimate of the situation"],
    releaseOn: "2026-12-02",
  },
  {
    title: "Captured! The Betty and Barney Hill UFO Experience",
    creator: "Stanton T. Friedman & Kathleen Marden",
    blurb: "Betty Hill's niece and nuclear physicist Stanton Friedman reopen the 1961 New Hampshire case with the couple's own papers and the Pease AFB radar report — the abduction case every later one is measured against.",
    query: "Captured Betty and Barney Hill UFO Experience Friedman Marden",
    match: ["betty hill", "barney hill", "pease"],
    releaseOn: "2026-12-02",
  },
  {
    title: "Above Top Secret",
    creator: "Timothy Good",
    blurb: "A landmark tour of official UFO documents from Britain, the US, the USSR and beyond — the book that made government paper, not anecdotes, the centre of the debate.",
    query: "Above Top Secret Good",
    match: ["nsa", "gchq", "ministry of defence"],
    releaseOn: "2026-12-03",
  },
  {
    title: "UFOs Explained",
    creator: "Philip J. Klass",
    blurb: "The skeptic's casebook: Aviation Week's senior editor takes famous sightings apart one at a time — the strongest counter-reading to keep beside these files.",
    query: "UFOs Explained Klass",
    match: ["klass", "plasma", "ball lightning"],
    releaseOn: "2026-12-03",
  },
  {
    title: "Flying Saucers from Outer Space",
    creator: "Donald E. Keyhoe",
    blurb: "Keyhoe's 1953 follow-up, written with Pentagon press-desk cooperation and quoting Air Force intelligence reports — the 1952 wave told from the paperwork of the time.",
    query: "Flying Saucers from Outer Space Keyhoe",
    match: ["keyhoe", "washington national", "1952 wave"],
    releaseOn: "2026-12-04",
  },
  {
    title: "The UFO Controversy in America",
    creator: "David M. Jacobs",
    blurb: "The first academic history of the subject (1975): how the Air Force, scientists, the press and civilian groups fought over UFOs, from the 1896 airships to the Condon Report.",
    query: "The UFO Controversy in America Jacobs",
    match: ["nicap", "condon", "airship"],
    releaseOn: "2026-12-04",
  },
  {
    title: "UFO Crash at Roswell",
    creator: "Kevin D. Randle & Donald R. Schmitt",
    blurb: "The 1991 investigation that rebuilt the Roswell story from hundreds of witness interviews — the case the Air Force's 1990s reports set out to answer.",
    query: "UFO Crash at Roswell Randle",
    match: ["roswell", "509th", "brazel"],
    releaseOn: "2026-12-05",
  },
  {
    title: "The Edge of Reality",
    creator: "J. Allen Hynek & Jacques Vallée",
    blurb: "Blue Book's chief scientist and his protégé in recorded conversation, 1975 — what the cases looked like from the inside once the Air Force contract was over.",
    query: "The Edge of Reality Hynek",
    match: ["hynek", "vallee"],
    releaseOn: "2026-12-05",
  },
  {
    title: "The Roswell Incident",
    creator: "Charles Berlitz & William L. Moore",
    blurb: "The 1980 book that put Roswell back on the map after 33 years — Jesse Marcel's first public account, and the start of every Roswell investigation since.",
    query: "The Roswell Incident Berlitz",
    match: ["roswell", "marcel"],
    releaseOn: "2026-12-06",
  },
  {
    title: "The Cash-Landrum UFO Incident",
    creator: "John F. Schuessler",
    blurb: "Texas, 1980: two women and a boy burned by a diamond-shaped object escorted by helicopters. The aerospace engineer who investigated it follows the injuries, the lawsuit and the official denials.",
    query: "The Cash-Landrum UFO Incident Schuessler",
    match: ["cash", "landrum", "huffman"],
    releaseOn: "2026-12-06",
  },
  {
    title: "Flying Saucers: A Modern Myth of Things Seen in the Skies",
    creator: "C. G. Jung",
    blurb: "Jung in 1958, at the height of the saucer era: whatever the objects are, what do they mean to us? The psychologist's careful reading still frames every report here.",
    query: "Flying Saucers A Modern Myth Jung",
    match: ["jung", "archetype", "mandala"],
    releaseOn: "2026-12-07",
  },
  {
    title: "UFOs: Myths, Conspiracies, and Realities",
    creator: "John B. Alexander",
    blurb: "A retired Army colonel who worked on classified anomaly studies asks who in government actually studied UFOs — and finds bureaucracy, not a master cover-up. The insider's sober counterweight.",
    query: "UFOs Myths Conspiracies and Realities Alexander",
    match: ["advanced theoretical physics", "cover-up", "alexander"],
    releaseOn: "2026-12-07",
  },
  {
    title: "Behind the Flying Saucers",
    creator: "Frank Scully",
    blurb: "The 1950 bestseller that launched the Aztec crash story — best read alongside the FBI's notes on the men who sold it.",
    query: "Behind the Flying Saucers Scully",
    match: ["aztec", "scully", "gebauer"],
    releaseOn: "2026-12-08",
  },
  {
    title: "Roswell: Inconvenient Facts and the Will to Believe",
    creator: "Karl T. Pflock",
    blurb: "A former CIA officer and one-time believer goes through the Roswell witnesses one by one and lands on Mogul — the most careful skeptical Roswell book.",
    query: "Roswell Inconvenient Facts Will to Believe Pflock",
    match: ["roswell", "mogul", "pflock"],
    releaseOn: "2026-12-08",
  },
  {
    title: "Out There",
    creator: "Howard Blum",
    blurb: "A New York Times reporter's 1990 account of a Pentagon UFO working group and the intelligence officers who tracked sightings in the 1980s.",
    query: "Out There Blum",
    match: ["working group", "pentagon"],
    releaseOn: "2026-12-09",
  },
  {
    title: "The UFO Files",
    creator: "David Clarke",
    blurb: "Britain's side of the files: the historian who helped release the Ministry of Defence UFO archive walks through it — Rendlesham, RAF radar and the desk that logged it all.",
    query: "The UFO Files Clarke",
    match: ["ministry of defence", "raf", "rendlesham"],
    releaseOn: "2026-12-09",
  },
  {
    title: "Shoot Them Down! The Flying Saucer Air Wars of 1952",
    creator: "Frank C. Feschino Jr.",
    blurb: "The Braxton County author reconstructs the summer of 1952, when jets were scrambled against UFOs across the US — built from the Blue Book reports of that wave.",
    query: "Shoot Them Down Flying Saucer Air Wars 1952 Feschino",
    match: ["scramble", "intercept", "f-94", "1952"],
    releaseOn: "2026-12-10",
  },
  {
    title: "Sky Crash",
    creator: "Brenda Butler, Dot Street & Jenny Randles",
    blurb: "The first book on Rendlesham Forest (1984), by the three researchers who broke the story — with the Halt memo and the locals' own accounts.",
    query: "Sky Crash Butler",
    match: ["rendlesham", "halt", "bentwaters", "woodbridge"],
    releaseOn: "2026-12-10",
  },
  {
    title: "Unconventional Flying Objects",
    creator: "Paul R. Hill",
    blurb: "A NASA Langley aerospace engineer works out the physics of UFO flight — acceleration, silence, glow — from the sighting data. Engineering, not belief.",
    query: "Unconventional Flying Objects Hill",
    match: ["propulsion", "nasa", "hypersonic"],
    releaseOn: "2026-12-11",
  },
  {
    title: "Close Encounters of the Fourth Kind",
    creator: "C. D. B. Bryan",
    blurb: "An acclaimed journalist attends MIT's 1992 abduction conference as a skeptic and writes the most even-handed reporting on abduction research there is.",
    query: "Close Encounters of the Fourth Kind Bryan",
    match: ["abduction", "mit", "mack"],
    releaseOn: "2026-12-11",
  },
  {
    title: "Project Blue Book",
    creator: "Brad Steiger",
    blurb: "The 1976 compilation that put actual Blue Book case reports, letters and memos in readers' hands soon after the files opened — the original paper trail, edited for the shelf.",
    query: "Project Blue Book Steiger",
    match: ["blue book"],
    releaseOn: "2026-12-12",
  },
  {
    title: "Situation Red: The UFO Siege",
    creator: "Leonard H. Stringfield",
    blurb: "A veteran NICAP investigator's 1977 report on the 1970s wave — and the first service-member testimonies about crash retrievals.",
    query: "Situation Red Stringfield",
    match: ["crash retrieval", "nicap", "1973"],
    releaseOn: "2026-12-12",
  },
  {
    title: "Alien Agenda",
    creator: "Jim Marrs",
    blurb: "A Texas newspaperman's sweep of the government UFO record, from foo fighters to MJ-12 — a map of claims to check against the primary files here.",
    query: "Alien Agenda Marrs",
    match: ["foo fighter", "mj-12", "majestic"],
    releaseOn: "2026-12-13",
  },
  {
    title: "The UFO Encyclopedia",
    creator: "Jerome Clark",
    blurb: "The reference work: thousands of entries on cases, people, investigations and hoaxes, written with a historian's caution — where to check a name or a date in these files.",
    query: "The UFO Encyclopedia Clark",
    releaseOn: "2026-12-13",
  },
  {
    title: "UFOs: The Public Deceived",
    creator: "Philip J. Klass",
    blurb: "Klass turns from sightings to the case for a cover-up and tests it document by document against FOIA releases — the skeptic's reading of these very files.",
    query: "UFOs The Public Deceived Klass",
    match: ["foia", "cover-up", "klass"],
    releaseOn: "2026-12-14",
  },
  {
    title: "Wonders in the Sky",
    creator: "Jacques Vallée & Chris Aubeck",
    blurb: "Five hundred sky anomalies from antiquity to 1879, each sourced and graded — the phenomenon, and the misreadings, began long before Blue Book.",
    query: "Wonders in the Sky Vallee",
    match: ["airship", "1896", "ancient"],
    releaseOn: "2026-12-14",
  },
];

// Every title, released or queued, in D1 affiliate_picks sort order.
export const SHELF: AffiliatePick[] = [...PICKS, ...QUEUED];

export const utcDay = (now: Date = new Date()): string => now.toISOString().slice(0, 10);

// The shelf as visitors see it today: the original picks plus every queued title
// whose release day has come.
export function livePicks(now: Date = new Date()): AffiliatePick[] {
  const today = utcDay(now);
  return SHELF.filter((p) => !p.releaseOn || p.releaseOn <= today);
}

export interface ShelfQueue {
  today: string;
  perDay: number;
  live: number;
  queued: number;
  nextReleaseOn: string | null;
  lastReleaseOn: string | null;
  daysLeft: number; // release days still ahead (today excluded)
}

export function shelfQueue(now: Date = new Date()): ShelfQueue {
  const today = utcDay(now);
  const ahead = SHELF.filter((p) => p.releaseOn && p.releaseOn > today).map((p) => p.releaseOn!).sort();
  return {
    today,
    perDay: PER_DAY,
    live: livePicks(now).length,
    queued: ahead.length,
    nextReleaseOn: ahead[0] ?? null,
    lastReleaseOn: ahead[ahead.length - 1] ?? null,
    daysLeft: new Set(ahead).size,
  };
}

// Topic hub pages: which picks show on each topic.
const TOPIC_PICKS: Record<string, string[]> = {
  "project-blue-book": ["The UFO Experience", "The Hynek UFO Report", "Project Blue Book Declassified", "The Report on Unidentified Flying Objects", "The Braxton County Monster", "Scientific Study of Unidentified Flying Objects", "Project Blue Book"],
  "flying-discs": ["The Coming of the Saucers", "Flying Saucers Are Real", "Flying Saucers from Outer Space", "Shoot Them Down! The Flying Saucer Air Wars of 1952"],
  "nuclear-sites": ["UFOs and Nukes", "Faded Giant"],
  "aawsap": ["Skinwalkers at the Pentagon", "Hunt for the Skinwalker"],
  "congress": ["Imminent", "UFO: The Inside Story", "UFOs: Generals, Pilots, and Government Officials Go on the Record", "A.D. After Disclosure", "In Plain Sight"],
  "fbi-62-hq-83894": ["The FBI-CIA-UFO Connection"],
};

export function picksForTopic(slug: string, now: Date = new Date()): AffiliatePick[] {
  const titles = TOPIC_PICKS[slug] ?? [];
  const live = livePicks(now);
  return titles.map((t) => live.find((p) => p.title === t)!).filter(Boolean);
}

// Doc pages: match record title+summary against pick keywords (max 2).
export function picksForRecord(title: string, summary: string, now: Date = new Date()): AffiliatePick[] {
  const hay = `${title} ${summary}`.toLowerCase();
  const scored = livePicks(now).map((p) => ({
    p,
    hits: (p.match ?? []).filter((k) => hay.includes(k)).length,
  })).filter((s) => s.hits > 0).sort((a, b) => b.hits - a.hits);
  return scored.slice(0, 2).map((s) => s.p);
}
