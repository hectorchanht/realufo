// Country archives migrated from the original static edition
// (release.realufo.org, gov-ufo-archive repo) in the 2026-12-16 phased
// 301-merge: every country's inflow now lands on realufo.org/archive/<slug>.
// Content extracted faithfully from legacy/<slug>/story.html + index.html
// and the archive record listings (data/<slug>.json, legacy/geipan/cases.json).
// Shared by the Worker crawler body (worker/lib/pages.ts) and the SPA screen
// (web/src/screens/CountryArchive.tsx) — one source, like pursue.ts.
export interface CountryArchive {
  slug: string;
  title: string;
  description: string;
  paras: { tag: string; text: string }[];
  links: { href: string; label: string }[];
  records: { title: string; desc: string; date: string; agency: string; href: string; source: string }[];
  relatedCases: string[];
}

export const COUNTRY_ARCHIVES: Record<string, CountryArchive> = {
  "argentina": {
    "slug": "argentina",
    "title": "Argentina · CEFAe",
    "description": "Argentina's CEFAe — the Fuerza Aérea Argentina's UAP investigation commission since 2011.",
    "paras": [
      {
        "tag": "p",
        "text": "Argentina's Comisión de Estudio de Fenómenos Aeroespaciales (CEFAe) was created by the Fuerza Aérea Argentina in August 2011 under Resolución 414/2011 . CEFAe sits inside the air force rather than civil aviation, making it the South American counterpart to the U.S. AARO model rather than to Chile's civilian SEFAA. Reports are accepted from civilians, pilots, and ATC. Investigative findings are released as periodic public statements."
      },
      {
        "tag": "h2",
        "text": "Mission (verbatim, Resolución 414/2011)"
      },
      {
        "tag": "p",
        "text": "\"Crear en el ámbito de la Fuerza Aérea Argentina la Comisión de Estudio de Fenómenos Aeroespaciales, la cual tendrá por objeto el estudio, investigación y análisis de los fenómenos aeroespaciales que sean denunciados o reportados, a los fines de determinar su origen y características.\""
      },
      {
        "tag": "p",
        "text": "CEFAe is a part-time multidisciplinary panel of FAA officers, civilian scientists from CONICET, and volunteer investigators. Reports are accepted by email; field investigations are dispatched for cases with corroborating sensor data or multiple witnesses. The commission has no standing budget allocation and runs on volunteer time."
      },
      {
        "tag": "p",
        "text": "2015 — preliminary report on a 2014 multi-witness event in Mar del Plata. 2017 — joint statement with CEFAA (Chile) and the FAB on cross-border air-traffic-control coordination for unidentified transponder returns. 2019 — public acknowledgement that \"un porcentaje significativo de los reportes carecen de explicación convencional tras la investigación\" ."
      },
      {
        "tag": "li",
        "text": "Rendlesham (UK MoD, 1980)"
      },
      {
        "tag": "li",
        "text": "Operação Prato (FAB, 1977)"
      },
      {
        "tag": "li",
        "text": "Phoenix Lights (USAF, 1997)"
      },
      {
        "tag": "p",
        "text": "CEFAe (Comisión de Estudio de Fenómenos Aeroespaciales) is the Fuerza Aérea Argentina's official UAP body, formed in 2011 under the Ministerio de Defensa. Operates inside the Air Force; investigates reports from pilots, ATC, and the public; publishes findings via FAA's institutional channels. Records are accessible via argentina.gob.ar/fuerzaaerea ."
      },
      {
        "tag": "h2",
        "text": "Every official entry-point."
      },
      {
        "tag": "p",
        "text": "Cards below deep-link into the official catalogs and institutional pages. Where direct PDFs were reachable they're mirrored locally; everything else opens on the live source."
      }
    ],
    "links": [
      {
        "href": "https://www.argentina.gob.ar/fuerzaaerea/cefae",
        "label": "www.argentina.gob.ar"
      },
      {
        "href": "https://www.argentina.gob.ar/fuerzaaerea",
        "label": "argentina.gob.ar/fuerzaaerea"
      }
    ],
    "records": [],
    "relatedCases": []
  },
  "brazil": {
    "slug": "brazil",
    "title": "Brazil — Força Aérea Brasileira / Arquivo Nacional",
    "description": "Brazil's declassified UFO (OVNI) records: ~4,500 documents from the Força Aérea Brasileira held at Arquivo Nacional.",
    "paras": [
      {
        "tag": "p",
        "text": "Brazil's Força Aérea Brasileira (FAB) ran a continuous UAP intake from 1952 through the OVNI declassification programme of 2005–2016 . Roughly 4,500 documents from FAB and the I, IV, V, VI Comandos Aéreos Regionais have been transferred to the Arquivo Nacional across five tranches (March 2008 – December 2016) and are publicly accessible under the Lei de Acesso à Informação ."
      },
      {
        "tag": "p",
        "text": "The Sistema de Investigação de Objetos Aéreos Não Identificados was the FAB's internal UAP reporting and investigation system, modelled in part on the U.S. Project Blue Book. Active 1969 until late 1980 when administrative funding was withdrawn. SIOANI records are core to the OVNI tranches."
      },
      {
        "tag": "h2",
        "text": "Operação Prato — the high-water mark"
      },
      {
        "tag": "p",
        "text": "Operação Prato (Sep 1977 – Jan 1978) was the largest, longest, and most-thoroughly documented military UAP investigation in South American history. 500+ pages of field reports, 16 mm film, photographic stills, and 80+ witness depositions led by Capt. Hollanda Lima."
      },
      {
        "tag": "h2",
        "text": "FAB Notimp 250 (2013) — institutional formalisation"
      },
      {
        "tag": "p",
        "text": "On 8 September 2013 the FAB issued Notimp 250 , a formal directive establishing the procedure for any citizen to submit a UAP report to Comando da Aeronáutica (COMAER) . The directive cites Operação Prato as institutional precedent and routes new reports to the Arquivo Nacional."
      },
      {
        "tag": "h2",
        "text": "Verbatim — FAB statement on the declassification programme"
      },
      {
        "tag": "p",
        "text": "\"Em cumprimento à Lei de Acesso à Informação e visando maior transparência, o Comando da Aeronáutica transfere ao Arquivo Nacional os documentos relativos a observações de objetos aéreos não identificados, possibilitando o livre acesso pelo público em geral.\" — Comando da Aeronáutica, March 2008"
      },
      {
        "tag": "li",
        "text": "Operação Prato — Colares (1977)"
      },
      {
        "tag": "li",
        "text": "Trindade Island (Jan 1958)"
      },
      {
        "tag": "li",
        "text": "Rendlesham (UK MoD, 1980)"
      },
      {
        "tag": "li",
        "text": "Operação Prato (FAB, 1977)"
      },
      {
        "tag": "li",
        "text": "Phoenix Lights (USAF, 1997)"
      },
      {
        "tag": "p",
        "text": "Between 2008 and 2016 , the Força Aérea Brasileira (FAB) declassified approximately 4,500 documents spanning 1952-2016 and transferred them to the Arquivo Nacional . A 2013 COMAER ordinance formalised the procedure for registering UFO reports. Releases are reusable under Lei nº 12.527/2011 (LAI) — Brazil's Freedom of Information Act."
      },
      {
        "tag": "h2",
        "text": "Featured cases — deep-dive stories"
      },
      {
        "tag": "h2",
        "text": "Both catalogs that hold Brazil's declassified UFO record."
      },
      {
        "tag": "p",
        "text": "Each card deep-links into either Arquivo Nacional's Dibrarq catalog or FAB CENDOC. Direct PDF download isn't available without a session, but the catalog pages list every available record and request channel."
      }
    ],
    "links": [
      {
        "href": "https://www.fab.mil.br/",
        "label": "www.fab.mil.br"
      },
      {
        "href": "https://dibrarq.arquivonacional.gov.br/index.php/objeto-voador-nao-identificado-ovni",
        "label": "Arquivo Nacional"
      },
      {
        "href": "https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2011/lei/l12527.htm",
        "label": "Lei nº 12.527/2011 (LAI)"
      },
      {
        "href": "https://dibrarq.arquivonacional.gov.br/",
        "label": "Dibrarq"
      }
    ],
    "records": [],
    "relatedCases": [
      "operacao-prato",
      "trindade",
      "varginha"
    ]
  },
  "canada": {
    "slug": "canada",
    "title": "Canada · LAC + Project Magnet",
    "description": "Canada's UFO records: Wilbert B. Smith's 1950s Operation Magnet at DOT, plus the Library and Archives Canada UFO collection.",
    "paras": [
      {
        "tag": "p",
        "text": "Canada's UAP record is preserved by Library and Archives Canada (LAC) . Two original-research programmes anchor the corpus: Project Magnet (1950–1954) under radio engineer Wilbert B. Smith at the Department of Transport, and Project Second Storey (1952–1954) a classified Defence Research Board panel. Their files plus subsequent civilian and military reports are publicly accessible at library-archives.canada.ca ."
      },
      {
        "tag": "p",
        "text": "Authorised 2 December 1950 by Department of Transport Deputy Minister C.M. Edwards as a small civilian-side UAP study under Wilbert Smith. Operated until August 1954 . Smith's interim report concluded: \"It appears, then, that we are faced with a substantial probability of the real existence of extraterrestrial vehicles, regardless of whether or not they fit into our scheme of things.\" The project was closed; the report remained classified until 1979."
      },
      {
        "tag": "p",
        "text": "A Defence Research Board sub-committee chaired by Dr. Peter Millman of the Dominion Observatory. Eight meetings between 1952–1954. Its final consensus was inconclusive but recommended formal collection of UAP reports — a recommendation that was not formally implemented in Canada."
      },
      {
        "tag": "p",
        "text": "LAC accessions and digitises both programmes' files under the Access to Information Act. The Project Magnet series (RG 12, RG 24) and Second Storey (RG 25, DRB papers) are publicly indexed and retrievable. Subsequent civilian and RCMP reports are added to the LAC catalogue on an ongoing basis under FOIA-equivalent ATIA requests."
      },
      {
        "tag": "li",
        "text": "Rendlesham (UK MoD, 1980)"
      },
      {
        "tag": "li",
        "text": "Operação Prato (FAB, 1977)"
      },
      {
        "tag": "li",
        "text": "Phoenix Lights (USAF, 1997)"
      },
      {
        "tag": "p",
        "text": "In 1950 , engineer Wilbert B. Smith launched Project Magnet at Canada's Department of Transport — the first state-funded UFO investigation programme anywhere. Project Second Story followed at the Defence Research Board. Both their records, plus subsequent RCMP and DND files, live at Library and Archives Canada ."
      },
      {
        "tag": "h2",
        "text": "Every official entry-point."
      },
      {
        "tag": "p",
        "text": "Cards below deep-link into the official catalogs and institutional pages. Where direct PDFs were reachable they're mirrored locally; everything else opens on the live source."
      }
    ],
    "links": [
      {
        "href": "https://www.bac-lac.gc.ca/",
        "label": "www.bac-lac.gc.ca"
      },
      {
        "href": "https://library-archives.canada.ca/",
        "label": "Library and Archives Canada"
      }
    ],
    "records": [],
    "relatedCases": [
      "falcon-lake",
      "shag-harbour"
    ]
  },
  "chile": {
    "slug": "chile",
    "title": "Chile · CEFAA / SEFAA",
    "description": "Chile's SEFAA (formerly CEFAA) — the world's only civil-aviation UAP unit, at DGAC.",
    "paras": [
      {
        "tag": "p",
        "text": "Chile's Dirección General de Aeronáutica Civil (DGAC) established the Comité de Estudios de Fenómenos Aéreos Anómalos (CEFAA) in 1997 under the authority of its airspace-safety mandate. Renamed SEFAA ( Sección ) in 2014, the unit is one of Latin America's three continuously-operating national UAP programmes. Its monthly dispatches are public, investigators are uniformed DGAC staff plus civilian academics, and the catalogue is now ~280 cases deep."
      },
      {
        "tag": "h2",
        "text": "Mission (verbatim, DGAC charter)"
      },
      {
        "tag": "p",
        "text": "\"El Comité de Estudios de Fenómenos Aéreos Anómalos tiene por objetivo el estudio sistemático de los reportes de observaciones de fenómenos aéreos anómalos en el espacio aéreo jurisdiccional chileno, con el fin de contribuir a la seguridad operacional aérea y al avance del conocimiento científico.\""
      },
      {
        "tag": "h2",
        "text": "Why DGAC and not the Air Force?"
      },
      {
        "tag": "p",
        "text": "The Chilean approach is intentionally civilian : CEFAA sits inside the civil aviation authority, not the FACH air force. This avoids the witness-suppression dynamic familiar in U.S./UK programmes and gives commercial pilots and ATC controllers a non-military reporting channel."
      },
      {
        "tag": "p",
        "text": "Investigative roster includes: a DGAC airspace officer (chair), a FACH liaison, an astronomer from the Cerro Tololo / Cerro Pachón observatory community, a meteorologist from the Dirección Meteorológica de Chile, and ad-hoc civilian academics."
      },
      {
        "tag": "h2",
        "text": "Notable cases in the SEFAA catalogue"
      },
      {
        "tag": "p",
        "text": "El Bosque 2010 — air-show video over Santiago, multiple amateur recordings, no aircraft tracked, no birds consistent with size. Investigated for 24 months; case \"sin explicación\" . Collahuasi 2013 — mining camp daylight observation, three witnesses, photo sequence. SEFAA finding: \"objeto no convencional, sin explicación natural conocida\" . Bahía de Quintero 2014 — coastal radar return corroborated by civilian video."
      },
      {
        "tag": "li",
        "text": "Rendlesham (UK MoD, 1980)"
      },
      {
        "tag": "li",
        "text": "Operação Prato (FAB, 1977)"
      },
      {
        "tag": "li",
        "text": "Phoenix Lights (USAF, 1997)"
      },
      {
        "tag": "p",
        "text": "SEFAA (Sección de Estudios de Fenómenos Aéreos Anómalos) — formerly CEFAA — is the world's only UAP unit embedded inside a civil aviation authority. Sitting within DGAC , it investigates anomalies reported by pilots, air traffic controllers, and the public, and publishes monthly resolved-case dispatches . Records reusable under Ley nº 20.285 (Acceso a la Información Pública)."
      },
      {
        "tag": "h2",
        "text": "The 2019 publication + every live SEFAA portal."
      },
      {
        "tag": "p",
        "text": "The DGAC's 2019 publication on CEFAA's investigative model is the one substantive PDF; the rest are deep-links into the live SEFAA dispatches and DGAC's press archive."
      }
    ],
    "links": [
      {
        "href": "https://www.sefaa.cl/",
        "label": "www.sefaa.cl"
      },
      {
        "href": "https://www.dgac.gob.cl/",
        "label": "DGAC"
      },
      {
        "href": "https://sefaa.dgac.gob.cl/category/casos-resueltos/",
        "label": "monthly resolved-case dispatches"
      },
      {
        "href": "https://www.bcn.cl/leychile/navegar?idNorma=276363",
        "label": "Ley nº 20.285"
      }
    ],
    "records": [],
    "relatedCases": [
      "el-bosque"
    ]
  },
  "geipan": {
    "slug": "geipan",
    "title": "GEIPAN — Phénomènes Aérospatiaux Non identifiés",
    "description": "France's GEIPAN — every one of 3,334 classified UAP cases (1977–present), plus official FAQ/methodology PDFs and sample case videos.",
    "paras": [
      {
        "tag": "p",
        "text": "France's Centre National d'Études Spatiales (CNES) has continuously operated a public UAP study programme since 1 May 1977 , when the Groupe d'Étude des Phénomènes Aérospatiaux Non identifiés (GEPAN) was created inside CNES by then-director Yves Sillard . Renamed SEPRA in 1988 and GEIPAN in 2005, the unit is the world's longest continuously operating government UAP investigation programme. Its 3,343 published cases are catalogued by witness location, observation type, and the four-tier PAN classification."
      },
      {
        "tag": "h2",
        "text": "Mission (verbatim, CNES governing decree)"
      },
      {
        "tag": "p",
        "text": "\"GEIPAN est chargé de collecter les témoignages d'observation de phénomènes aérospatiaux non identifiés, d'enquêter et d'analyser ces témoignages, et de mettre à la disposition du public les résultats de ses travaux.\" In English: \"GEIPAN is responsible for collecting UAP observation reports, investigating and analysing them, and making the results of its work available to the public.\""
      },
      {
        "tag": "p",
        "text": "PAN A — phénomène identifié (identified — astronomical, aeronautical, atmospheric). PAN B — phénomène probablement identifié (probably identified). PAN C — données insuffisantes (insufficient data). PAN D — phénomène non identifié (unidentified after exhaustive investigation). Sub-divided into D1 (without physical effects) and D2 (with physical effects). As of the most recent publicly-released breakdown, PAN D cases represent approximately 3.4% of the corpus."
      },
      {
        "tag": "p",
        "text": "GEIPAN takes reports from civilian witnesses via online form, mail, or phone. Investigators include retired CNES engineers and trained civilian volunteers. Each report passes through: (1) witness interview, (2) site survey if applicable, (3) corroboration against aviation records, satellite passes, meteorological data, (4) classification, (5) publication on the public case database."
      },
      {
        "tag": "h2",
        "text": "Why this matters globally"
      },
      {
        "tag": "p",
        "text": "GEIPAN is uniquely civilian and transparent : every case file (anonymised) is published, classification methodology is documented, and methodology updates are released as PDF whitepapers. AARO's modern multi-sensor framework cites GEIPAN as a structural precedent."
      },
      {
        "tag": "li",
        "text": "Rendlesham (UK MoD, 1980)"
      },
      {
        "tag": "li",
        "text": "Operação Prato (FAB, 1977)"
      },
      {
        "tag": "li",
        "text": "Phoenix Lights (USAF, 1997)"
      },
      {
        "tag": "p",
        "text": "GEIPAN at CNES is the world's longest-running official civilian UAP programme. 3,334 cases classified and published in the public database — every one of them browsable below. Tone: French blue."
      },
      {
        "tag": "h2",
        "text": "Every classified case GEIPAN has published."
      },
      {
        "tag": "p",
        "text": "All 3,334 cases from the GEIPAN public database, plus the official methodology PDFs and sample case videos. Filter by PAN class (A/B/C/D), department, or observation year. Click any case → full investigative file on cnes-geipan.fr."
      }
    ],
    "links": [
      {
        "href": "https://www.cnes-geipan.fr/",
        "label": "www.cnes-geipan.fr"
      },
      {
        "href": "https://cnes.fr/",
        "label": "CNES"
      },
      {
        "href": "https://www.cnes-geipan.fr/fr/recherche/cas",
        "label": "public database"
      }
    ],
    "records": [
      {
        "title": "GEIPAN — FAQ (English)",
        "desc": "Official press FAQ — history, methodology, classification scheme.",
        "date": "2021",
        "agency": "GEIPAN / CNES",
        "href": "https://release.realufo.org/geipan/pdfs/GEIPAN-FAQ-English.pdf",
        "source": "https://www.cnes-geipan.fr/sites/default/files/2021-08/FAQ%20-%20Press%20-%20English.pdf"
      },
      {
        "title": "GEIPAN — FAQ (Français)",
        "desc": "Dossier de presse officiel — historique, méthodologie, classification PAN A/B/C/D.",
        "date": "2021",
        "agency": "GEIPAN / CNES",
        "href": "https://release.realufo.org/geipan/pdfs/GEIPAN-FAQ-Francais.pdf",
        "source": "https://www.cnes-geipan.fr/sites/default/files/2021-08/FAQ%20-%20Dossier%20presse.pdf"
      },
      {
        "title": "GEIPAN — Mission, History, Methodology (English)",
        "desc": "Mission, 1977-present history, scientific methodology, PAN A/B/C/D taxonomy.",
        "date": "2021",
        "agency": "GEIPAN / CNES",
        "href": "https://release.realufo.org/geipan/pdfs/GEIPAN-Mission-Method-English.pdf",
        "source": "https://www.cnes-geipan.fr/sites/default/files/2021-08/GEIPAN-informationenglish.pdf"
      },
      {
        "title": "GEIPAN — Mission, Historique, Méthodologie (Français)",
        "desc": "Document officiel — mission, historique, méthodologie, classification PAN A/B/C/D.",
        "date": "2021",
        "agency": "GEIPAN / CNES",
        "href": "https://release.realufo.org/geipan/pdfs/GEIPAN-Mission-Methode-Francais.pdf",
        "source": "https://www.cnes-geipan.fr/sites/default/files/2021-08/GEIPAN-informations.pdf"
      },
      {
        "title": "Saint-Germain-en-Laye (78) — 30 May 2020",
        "desc": "Witness video of an unidentified luminous object.",
        "date": "30 May 2020",
        "agency": "GEIPAN",
        "href": "https://release.realufo.org/geipan/videos/Saint-Germain-en-Laye-2020-05-30.mp4",
        "source": "https://www.cnes-geipan.fr/fr/recherche/cas"
      },
      {
        "title": "Lyon (69) — 19 December 2019",
        "desc": "Witness video of an unidentified phenomenon.",
        "date": "19 Dec 2019",
        "agency": "GEIPAN",
        "href": "https://release.realufo.org/geipan/videos/Lyon-2019-12-19.mp4",
        "source": "https://www.cnes-geipan.fr/fr/recherche/cas"
      },
      {
        "title": "Cases by Phenomenon Type (2024)",
        "desc": "GEIPAN's 2024 breakdown of identified phenomena.",
        "date": "2024",
        "agency": "GEIPAN",
        "href": "https://release.realufo.org/geipan/assets/images/GEIPAN-Cases-By-Phenomenon-2024.png",
        "source": "https://www.cnes-geipan.fr/fr/stats"
      },
      {
        "title": "IPACO® team (2025)",
        "desc": "GEIPAN's IPACO® image/video authentication software team.",
        "date": "2025",
        "agency": "GEIPAN / CNES",
        "href": "https://release.realufo.org/geipan/assets/images/IPACO-team-2025.jpg",
        "source": "https://www.cnes-geipan.fr/"
      },
      {
        "title": "Starlink satellite flare note",
        "desc": "GEIPAN's 2024 information note on Starlink-related misidentifications.",
        "date": "2024",
        "agency": "GEIPAN",
        "href": "https://release.realufo.org/geipan/assets/images/Starlink-flare-note-2024.jpg",
        "source": "https://www.cnes-geipan.fr/"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2026-01-51731?page=%2C0",
        "source": "https://www.cnes-geipan.fr/fr/cas/2026-01-51731?page=%2C0"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2026-01-51730?page=%2C0",
        "source": "https://www.cnes-geipan.fr/fr/cas/2026-01-51730?page=%2C0"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2026-01-51724?page=%2C0",
        "source": "https://www.cnes-geipan.fr/fr/cas/2026-01-51724?page=%2C0"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-12-51729?field_date_value=2021-06-26&amp;field_is_new_value=1&amp;order=field_date_d_observation_textuel&amp;page=8&amp;sort=desc",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-12-51729?field_date_value=2021-06-26&amp;field_is_new_value=1&amp;order=field_date_d_observation_textuel&amp;page=8&amp;sort=desc"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-11-51716?page=%2C0",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-11-51716?page=%2C0"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-12-51727?page=%2C0",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-12-51727?page=%2C0"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-11-51711?page=%2C1",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-11-51711?page=%2C1"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-11-51710?page=%2C1",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-11-51710?page=%2C1"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-11-51709?customGetLattitude=41.2370859051563&amp;customGetLongitude=7.550679783806908&amp;customGetZoom=5&amp;field_agregation_index_value=&amp;field_classification_des_cas_target_id%5B13%5D=13&amp;field_date_d_observation_value%5Bmin%5D=&amp;field_date_d_observation_value%5Bmax%5D=&amp;field_date_value=&amp;field_departement_target_id=&amp;field_document_existe_ou_pas_value=All&amp;field_is_new_value=All&amp;field_is_revisited_value=All&amp;field_latitude_value%5Bmin%5D=31.765537409484374&amp;field_latitude_value%5Bmax%5D=50.708634400828224&amp;field_longitude_value%5Bmin%5D=-5.127542872443095&amp;field_longitude_value%5Bmax%5D=20.22890244005691&amp;field_phenomene_target_id=&amp;field_type_de_cas_target_id=All&amp;order=field_date&amp;page=29&amp;sort=desc",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-11-51709?customGetLattitude=41.2370859051563&amp;customGetLongitude=7.550679783806908&amp;customGetZoom=5&amp;field_agregation_index_value=&amp;field_classification_des_cas_target_id%5B13%5D=13&amp;field_date_d_observation_value%5Bmin%5D=&amp;field_date_d_observation_value%5Bmax%5D=&amp;field_date_value=&amp;field_departement_target_id=&amp;field_document_existe_ou_pas_value=All&amp;field_is_new_value=All&amp;field_is_revisited_value=All&amp;field_latitude_value%5Bmin%5D=31.765537409484374&amp;field_latitude_value%5Bmax%5D=50.708634400828224&amp;field_longitude_value%5Bmin%5D=-5.127542872443095&amp;field_longitude_value%5Bmax%5D=20.22890244005691&amp;field_phenomene_target_id=&amp;field_type_de_cas_target_id=All&amp;order=field_date&amp;page=29&amp;sort=desc"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-11-51725?page=%2C1",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-11-51725?page=%2C1"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-11-51712?page=%2C1",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-11-51712?page=%2C1"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-10-51705?page=%2C1",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-10-51705?page=%2C1"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-10-51703?page=%2C2",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-10-51703?page=%2C2"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-10-51704?page=%2C2",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-10-51704?page=%2C2"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-10-51708?page=%2C2",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-10-51708?page=%2C2"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-10-51702?page=%2C2",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-10-51702?page=%2C2"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-10-51701?page=%2C2",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-10-51701?page=%2C2"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-09-51692?page=%2C2",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-09-51692?page=%2C2"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-09-51697?page=%2C3",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-09-51697?page=%2C3"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-09-51688?page=%2C3",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-09-51688?page=%2C3"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-09-51689?customGetLattitude=41.2370859051563&amp;customGetLongitude=7.550679783806908&amp;customGetZoom=5&amp;field_agregation_index_value=&amp;field_classification_des_cas_target_id%5B13%5D=13&amp;field_date_d_observation_value%5Bmin%5D=&amp;field_date_d_observation_value%5Bmax%5D=&amp;field_date_value=&amp;field_departement_target_id=&amp;field_document_existe_ou_pas_value=All&amp;field_is_new_value=All&amp;field_is_revisited_value=All&amp;field_latitude_value%5Bmin%5D=31.765537409484374&amp;field_latitude_value%5Bmax%5D=50.708634400828224&amp;field_longitude_value%5Bmin%5D=-5.127542872443095&amp;field_longitude_value%5Bmax%5D=20.22890244005691&amp;field_phenomene_target_id=&amp;field_type_de_cas_target_id=All&amp;order=field_date&amp;page=29&amp;sort=desc",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-09-51689?customGetLattitude=41.2370859051563&amp;customGetLongitude=7.550679783806908&amp;customGetZoom=5&amp;field_agregation_index_value=&amp;field_classification_des_cas_target_id%5B13%5D=13&amp;field_date_d_observation_value%5Bmin%5D=&amp;field_date_d_observation_value%5Bmax%5D=&amp;field_date_value=&amp;field_departement_target_id=&amp;field_document_existe_ou_pas_value=All&amp;field_is_new_value=All&amp;field_is_revisited_value=All&amp;field_latitude_value%5Bmin%5D=31.765537409484374&amp;field_latitude_value%5Bmax%5D=50.708634400828224&amp;field_longitude_value%5Bmin%5D=-5.127542872443095&amp;field_longitude_value%5Bmax%5D=20.22890244005691&amp;field_phenomene_target_id=&amp;field_type_de_cas_target_id=All&amp;order=field_date&amp;page=29&amp;sort=desc"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-09-51707?page=%2C3",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-09-51707?page=%2C3"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-09-51693?page=%2C3",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-09-51693?page=%2C3"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-09-51676?page=%2C3",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-09-51676?page=%2C3"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-09-51684?page=%2C4",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-09-51684?page=%2C4"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-09-51674?field_agregation_index_value=&amp;field_date_d_observation_value%5Bmax%5D=&amp;field_date_d_observation_value%5Bmin%5D=&amp;field_date_value=2021-06-26&amp;field_departement_target_id=&amp;field_document_existe_ou_pas_value=All&amp;field_is_new_value=1&amp;field_is_revisited_value=All&amp;field_latitude_value%5Bmax%5D=&amp;field_latitude_value%5Bmin%5D=&amp;field_longitude_value%5Bmax%5D=&amp;field_longitude_value%5Bmin%5D=&amp;field_phenomene_target_id=&amp;field_type_de_cas_target_id=All&amp;order=field_date_d_observation&amp;page=%2C4&amp;sort=asc",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-09-51674?field_agregation_index_value=&amp;field_date_d_observation_value%5Bmax%5D=&amp;field_date_d_observation_value%5Bmin%5D=&amp;field_date_value=2021-06-26&amp;field_departement_target_id=&amp;field_document_existe_ou_pas_value=All&amp;field_is_new_value=1&amp;field_is_revisited_value=All&amp;field_latitude_value%5Bmax%5D=&amp;field_latitude_value%5Bmin%5D=&amp;field_longitude_value%5Bmax%5D=&amp;field_longitude_value%5Bmin%5D=&amp;field_phenomene_target_id=&amp;field_type_de_cas_target_id=All&amp;order=field_date_d_observation&amp;page=%2C4&amp;sort=asc"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-09-51681?field_agregation_index_value=&amp;field_classification_des_cas_target_id%5B0%5D=12&amp;field_date_d_observation_value%5Bmin%5D=&amp;field_date_d_observation_value%5Bmax%5D=&amp;field_date_value=&amp;field_departement_target_id=&amp;field_document_existe_ou_pas_value=All&amp;field_is_new_value=All&amp;field_is_revisited_value=All&amp;field_latitude_value%5Bmin%5D=&amp;field_latitude_value%5Bmax%5D=&amp;field_longitude_value%5Bmin%5D=&amp;field_longitude_value%5Bmax%5D=&amp;field_phenomene_target_id=&amp;field_type_de_cas_target_id=All&amp;order=field_date_d_observation&amp;page=6&amp;sort=desc",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-09-51681?field_agregation_index_value=&amp;field_classification_des_cas_target_id%5B0%5D=12&amp;field_date_d_observation_value%5Bmin%5D=&amp;field_date_d_observation_value%5Bmax%5D=&amp;field_date_value=&amp;field_departement_target_id=&amp;field_document_existe_ou_pas_value=All&amp;field_is_new_value=All&amp;field_is_revisited_value=All&amp;field_latitude_value%5Bmin%5D=&amp;field_latitude_value%5Bmax%5D=&amp;field_longitude_value%5Bmin%5D=&amp;field_longitude_value%5Bmax%5D=&amp;field_phenomene_target_id=&amp;field_type_de_cas_target_id=All&amp;order=field_date_d_observation&amp;page=6&amp;sort=desc"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-08-51686?field_agregation_index_value=&amp;field_classification_des_cas_target_id%5B0%5D=12&amp;field_date_d_observation_value%5Bmin%5D=&amp;field_date_d_observation_value%5Bmax%5D=&amp;field_date_value=&amp;field_departement_target_id=&amp;field_document_existe_ou_pas_value=All&amp;field_is_new_value=All&amp;field_is_revisited_value=All&amp;field_latitude_value%5Bmin%5D=&amp;field_latitude_value%5Bmax%5D=&amp;field_longitude_value%5Bmin%5D=&amp;field_longitude_value%5Bmax%5D=&amp;field_phenomene_target_id=&amp;field_type_de_cas_target_id=All&amp;order=field_date_d_observation&amp;page=6&amp;sort=desc",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-08-51686?field_agregation_index_value=&amp;field_classification_des_cas_target_id%5B0%5D=12&amp;field_date_d_observation_value%5Bmin%5D=&amp;field_date_d_observation_value%5Bmax%5D=&amp;field_date_value=&amp;field_departement_target_id=&amp;field_document_existe_ou_pas_value=All&amp;field_is_new_value=All&amp;field_is_revisited_value=All&amp;field_latitude_value%5Bmin%5D=&amp;field_latitude_value%5Bmax%5D=&amp;field_longitude_value%5Bmin%5D=&amp;field_longitude_value%5Bmax%5D=&amp;field_phenomene_target_id=&amp;field_type_de_cas_target_id=All&amp;order=field_date_d_observation&amp;page=6&amp;sort=desc"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-08-51713?page=%2C4",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-08-51713?page=%2C4"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-08-51687?field_agregation_index_value=&amp;field_classification_des_cas_target_id%5B0%5D=12&amp;field_date_d_observation_value%5Bmin%5D=&amp;field_date_d_observation_value%5Bmax%5D=&amp;field_date_value=&amp;field_departement_target_id=&amp;field_document_existe_ou_pas_value=All&amp;field_is_new_value=All&amp;field_is_revisited_value=All&amp;field_latitude_value%5Bmin%5D=&amp;field_latitude_value%5Bmax%5D=&amp;field_longitude_value%5Bmin%5D=&amp;field_longitude_value%5Bmax%5D=&amp;field_phenomene_target_id=&amp;field_type_de_cas_target_id=All&amp;order=field_date_d_observation&amp;page=6&amp;sort=desc",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-08-51687?field_agregation_index_value=&amp;field_classification_des_cas_target_id%5B0%5D=12&amp;field_date_d_observation_value%5Bmin%5D=&amp;field_date_d_observation_value%5Bmax%5D=&amp;field_date_value=&amp;field_departement_target_id=&amp;field_document_existe_ou_pas_value=All&amp;field_is_new_value=All&amp;field_is_revisited_value=All&amp;field_latitude_value%5Bmin%5D=&amp;field_latitude_value%5Bmax%5D=&amp;field_longitude_value%5Bmin%5D=&amp;field_longitude_value%5Bmax%5D=&amp;field_phenomene_target_id=&amp;field_type_de_cas_target_id=All&amp;order=field_date_d_observation&amp;page=6&amp;sort=desc"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-08-51670?page=%2C5",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-08-51670?page=%2C5"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-08-51671?field_agregation_index_value=orange&amp;field_date_d_observation_value%5Bmin%5D=&amp;field_date_d_observation_value%5Bmax%5D=&amp;field_date_value=&amp;field_departement_target_id=&amp;field_document_existe_ou_pas_value=All&amp;field_is_new_value=All&amp;field_is_revisited_value=All&amp;field_latitude_value%5Bmin%5D=&amp;field_latitude_value%5Bmax%5D=&amp;field_longitude_value%5Bmin%5D=&amp;field_longitude_value%5Bmax%5D=&amp;field_phenomene_target_id=&amp;field_type_de_cas_target_id=All&amp;order=title&amp;page=16&amp;sort=asc",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-08-51671?field_agregation_index_value=orange&amp;field_date_d_observation_value%5Bmin%5D=&amp;field_date_d_observation_value%5Bmax%5D=&amp;field_date_value=&amp;field_departement_target_id=&amp;field_document_existe_ou_pas_value=All&amp;field_is_new_value=All&amp;field_is_revisited_value=All&amp;field_latitude_value%5Bmin%5D=&amp;field_latitude_value%5Bmax%5D=&amp;field_longitude_value%5Bmin%5D=&amp;field_longitude_value%5Bmax%5D=&amp;field_phenomene_target_id=&amp;field_type_de_cas_target_id=All&amp;order=title&amp;page=16&amp;sort=asc"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-07-51669?page=%2C5",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-07-51669?page=%2C5"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-07-51680?page=%2C5",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-07-51680?page=%2C5"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-07-51666?page=%2C5",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-07-51666?page=%2C5"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-06-51662?page=%2C5",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-06-51662?page=%2C5"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-06-51675?page=%2C6",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-06-51675?page=%2C6"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-05-51653?page=%2C6",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-05-51653?page=%2C6"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-05-51647?page=%2C6",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-05-51647?page=%2C6"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-05-51649?page=%2C6",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-05-51649?page=%2C6"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-05-51660?field_agregation_index_value=orange&amp;field_date_d_observation_value%5Bmin%5D=&amp;field_date_d_observation_value%5Bmax%5D=&amp;field_date_value=&amp;field_departement_target_id=&amp;field_document_existe_ou_pas_value=All&amp;field_is_new_value=All&amp;field_is_revisited_value=All&amp;field_latitude_value%5Bmin%5D=&amp;field_latitude_value%5Bmax%5D=&amp;field_longitude_value%5Bmin%5D=&amp;field_longitude_value%5Bmax%5D=&amp;field_phenomene_target_id=&amp;field_type_de_cas_target_id=All&amp;order=title&amp;page=16&amp;sort=asc",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-05-51660?field_agregation_index_value=orange&amp;field_date_d_observation_value%5Bmin%5D=&amp;field_date_d_observation_value%5Bmax%5D=&amp;field_date_value=&amp;field_departement_target_id=&amp;field_document_existe_ou_pas_value=All&amp;field_is_new_value=All&amp;field_is_revisited_value=All&amp;field_latitude_value%5Bmin%5D=&amp;field_latitude_value%5Bmax%5D=&amp;field_longitude_value%5Bmin%5D=&amp;field_longitude_value%5Bmax%5D=&amp;field_phenomene_target_id=&amp;field_type_de_cas_target_id=All&amp;order=title&amp;page=16&amp;sort=asc"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-05-51648?page=%2C6",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-05-51648?page=%2C6"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-04-51639?page=%2C7",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-04-51639?page=%2C7"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-04-51643?page=%2C7",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-04-51643?page=%2C7"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-04-51635?page=%2C7",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-04-51635?page=%2C7"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-04-51638?customGetLattitude=41.2370859051563&amp;customGetLongitude=7.550679783806908&amp;customGetZoom=5&amp;field_agregation_index_value=&amp;field_classification_des_cas_target_id%5B13%5D=13&amp;field_date_d_observation_value%5Bmin%5D=&amp;field_date_d_observation_value%5Bmax%5D=&amp;field_date_value=&amp;field_departement_target_id=&amp;field_document_existe_ou_pas_value=All&amp;field_is_new_value=All&amp;field_is_revisited_value=All&amp;field_latitude_value%5Bmin%5D=31.765537409484374&amp;field_latitude_value%5Bmax%5D=50.708634400828224&amp;field_longitude_value%5Bmin%5D=-5.127542872443095&amp;field_longitude_value%5Bmax%5D=20.22890244005691&amp;field_phenomene_target_id=&amp;field_type_de_cas_target_id=All&amp;order=field_date&amp;page=29&amp;sort=desc",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-04-51638?customGetLattitude=41.2370859051563&amp;customGetLongitude=7.550679783806908&amp;customGetZoom=5&amp;field_agregation_index_value=&amp;field_classification_des_cas_target_id%5B13%5D=13&amp;field_date_d_observation_value%5Bmin%5D=&amp;field_date_d_observation_value%5Bmax%5D=&amp;field_date_value=&amp;field_departement_target_id=&amp;field_document_existe_ou_pas_value=All&amp;field_is_new_value=All&amp;field_is_revisited_value=All&amp;field_latitude_value%5Bmin%5D=31.765537409484374&amp;field_latitude_value%5Bmax%5D=50.708634400828224&amp;field_longitude_value%5Bmin%5D=-5.127542872443095&amp;field_longitude_value%5Bmax%5D=20.22890244005691&amp;field_phenomene_target_id=&amp;field_type_de_cas_target_id=All&amp;order=field_date&amp;page=29&amp;sort=desc"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-03-51637?page=%2C7",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-03-51637?page=%2C7"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-03-51657?page=%2C7",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-03-51657?page=%2C7"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-03-51629?page=%2C8",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-03-51629?page=%2C8"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-03-51630?page=%2C8",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-03-51630?page=%2C8"
      },
      {
        "title": "link",
        "desc": "",
        "date": "",
        "agency": "GEIPAN",
        "href": "https://www.cnes-geipan.fr/fr/cas/2025-03-51627?page=%2C8",
        "source": "https://www.cnes-geipan.fr/fr/cas/2025-03-51627?page=%2C8"
      }
    ],
    "relatedCases": [
      "trans-en-provence",
      "valensole"
    ]
  },
  "italy": {
    "slug": "italy",
    "title": "Italy · Aeronautica Militare",
    "description": "Italy's Aeronautica Militare UFO records — Reparto Generale Sicurezza Stato Maggiore Aeronautica declassifications since 2008.",
    "paras": [
      {
        "tag": "p",
        "text": "Italy's Aeronautica Militare (AM) has operated a public UFO reporting channel since 1978 , when Stato Maggiore della Difesa codified the procedure for civilian and military sightings to be filed at the Reparto Generale Sicurezza (RGS) . Italy is unusual in Europe for keeping a continuously-staffed military UFO desk rather than transferring the function to a civilian aviation body."
      },
      {
        "tag": "p",
        "text": "Reports flow from civilian witnesses or air-traffic-control units to the local Reparto Generale Sicurezza , which forwards them to Stato Maggiore Aeronautica . The AM periodically declassifies aggregate data under the 2013 FOIA statute ( D.lgs. 33/2013 )."
      },
      {
        "tag": "h2",
        "text": "Notable cases in the AM corpus"
      },
      {
        "tag": "p",
        "text": "1973 Caselle — Turin Caselle airport ATC + multiple commercial pilot reports; sustained radar return. 1978–1979 wave — large multi-witness wave across northern Italy; AM publishes annual aggregate counts. 2012–2014 Sicilia / Sardegna cluster — formally investigated; majority resolved as conventional traffic; ~12% unresolved."
      },
      {
        "tag": "h2",
        "text": "Verbatim — Italian Air Force statement, 2014"
      },
      {
        "tag": "p",
        "text": "\"Lo Stato Maggiore Aeronautica conferma di ricevere e analizzare le segnalazioni di avvistamenti di OVNI da parte di cittadini, piloti e personale di torre di controllo. Le indagini sono condotte in coordinamento con ENAV, l'Aeronautica Civile e, ove appropriato, con i Reparti Generali dell'Aeronautica.\""
      },
      {
        "tag": "li",
        "text": "Rendlesham (UK MoD, 1980)"
      },
      {
        "tag": "li",
        "text": "Operação Prato (FAB, 1977)"
      },
      {
        "tag": "li",
        "text": "Phoenix Lights (USAF, 1997)"
      },
      {
        "tag": "p",
        "text": "Italy's Aeronautica Militare has investigated aerial phenomena since 1933 — the longest unbroken state interest worldwide. Since 2008 , the Stato Maggiore Aeronautica has systematically declassified UFO case files via the Sicurezza Aerea portal. Records spread across Aeronautica Militare archives and ufficio statistica. Source: aeronautica.difesa.it ."
      },
      {
        "tag": "h2",
        "text": "Every official entry-point."
      },
      {
        "tag": "p",
        "text": "Cards below deep-link into the official catalogs and institutional pages. Where direct PDFs were reachable they're mirrored locally; everything else opens on the live source."
      }
    ],
    "links": [
      {
        "href": "https://www.aeronautica.difesa.it/",
        "label": "www.aeronautica.difesa.it"
      }
    ],
    "records": [],
    "relatedCases": []
  },
  "peru": {
    "slug": "peru",
    "title": "Peru · OIFAA",
    "description": "Peru's OIFAA — Fuerza Aérea del Perú's anomalous aerial phenomena investigation office, reactivated 2022.",
    "paras": [
      {
        "tag": "p",
        "text": "Peru's Oficina de Investigación de Fenómenos Aéreos Anómalos (OIFAA) was established in October 2001 inside the Fuerza Aérea del Perú (FAP) after the high-profile 1980 Mariano Melgar Air Base incident at La Joya — in which an FAP Sukhoi-22 pilot, Lt. Oscar Santamaría Huertas , was vectored to intercept an unidentified object and reported firing 64 cannon rounds with no observed effect."
      },
      {
        "tag": "h2",
        "text": "Founding case — La Joya, April 1980"
      },
      {
        "tag": "p",
        "text": "On 11 April 1980 , an FAP base reported a stationary metallic spheroid at altitude. Lt. Oscar Santamaría Huertas was scrambled in a Sukhoi-22. His post-action report, partially declassified by FAP in 2007, describes the object \"acelerando vertiginosamente fuera de mi alcance\" after he opened fire from approximately 500 m."
      },
      {
        "tag": "h2",
        "text": "OIFAA mission (verbatim, founding directive)"
      },
      {
        "tag": "p",
        "text": "\"La Oficina de Investigación de Fenómenos Aéreos Anómalos tendrá la responsabilidad de recibir, registrar, investigar y analizar las denuncias de fenómenos aéreos anómalos en el espacio aéreo nacional, así como de cooperar con organismos similares de otros países en el intercambio de información.\""
      },
      {
        "tag": "p",
        "text": "OIFAA was placed on administrative pause from 2008 to 2012, reactivated under Comando Conjunto in 2013, and continues to accept civilian reports via FAP's public channels. Case files are released on request under Ley 27.806."
      },
      {
        "tag": "li",
        "text": "Rendlesham (UK MoD, 1980)"
      },
      {
        "tag": "li",
        "text": "Operação Prato (FAB, 1977)"
      },
      {
        "tag": "li",
        "text": "Phoenix Lights (USAF, 1997)"
      },
      {
        "tag": "p",
        "text": "OIFAA (Oficina de Investigación de Fenómenos Aéreos Anómalos) is the Fuerza Aérea del Perú's UAP investigation office. Originally founded in 2001 , deactivated, then reactivated in 2022 by FAP directive. Receives reports from pilots, ATC and the public; cross-correlates with radar / satellite data. Sources: fap.mil.pe ."
      },
      {
        "tag": "h2",
        "text": "Every official entry-point."
      },
      {
        "tag": "p",
        "text": "Cards below deep-link into the official catalogs and institutional pages. Where direct PDFs were reachable they're mirrored locally; everything else opens on the live source."
      }
    ],
    "links": [
      {
        "href": "https://www.gob.pe/fap",
        "label": "www.gob.pe"
      },
      {
        "href": "https://www.fap.mil.pe/",
        "label": "fap.mil.pe"
      }
    ],
    "records": [],
    "relatedCases": []
  },
  "spain": {
    "slug": "spain",
    "title": "Spain · Ejército del Aire",
    "description": "Spain's declassified Air Force UFO archive — 1,900 pages, 86 cases, released 1992-1999 under General Alfredo Chamorro Chapinal.",
    "paras": [
      {
        "tag": "p",
        "text": "Spain's Ejército del Aire (EA) ran a continuous classified UAP intake from 1962 through 1992 , when most of the corpus was declassified under Orden 13/1992 of the Ministerio de Defensa. Some 1,900 pages, covering ~80 case files, were transferred to public access through the Air Force Historical Archive in Villaviciosa de Odón. Spain was the first European NATO state to declassify the bulk of its UAP corpus to civilian researchers."
      },
      {
        "tag": "h2",
        "text": "Verbatim — Orden 13/1992, Ministerio de Defensa"
      },
      {
        "tag": "p",
        "text": "\"Se desclasifica con carácter general la totalidad de la documentación relativa a observaciones de objetos volantes no identificados que obran en poder de los Servicios de Información del Ejército del Aire, declarándola accesible al público en general.\""
      },
      {
        "tag": "p",
        "text": "Caso Manises, 11 Nov 1979 — TAE Supercaravelle JK297 forced to divert and land at Manises (Valencia) after two luminous objects paced the aircraft. Mirage F1 fighters scrambled. Full file released 1994. Caso Talavera la Real, 12 Nov 1976 — Badajoz air base, multiple ground witnesses, photographic stills. Caso Canarias, 22 Jun 1976 — Y-shaped object reported by multiple ships and aircraft over the Atlantic west of Gran Canaria."
      },
      {
        "tag": "h2",
        "text": "Why this matters historically"
      },
      {
        "tag": "p",
        "text": "The 1992 declassification programme was led, internally, by Capt. Juan Antonio Fernández Peris at SIDA (Servicio de Información de la Defensa Aérea). Its comprehensiveness — declassifying essentially the entire corpus — set the model that France's GEIPAN and Italy's AM later adapted."
      },
      {
        "tag": "li",
        "text": "Rendlesham (UK MoD, 1980)"
      },
      {
        "tag": "li",
        "text": "Operação Prato (FAB, 1977)"
      },
      {
        "tag": "li",
        "text": "Phoenix Lights (USAF, 1997)"
      },
      {
        "tag": "p",
        "text": "Between 1992 and 1999 , Spain's Ejército del Aire became one of the first NATO air forces to systematically declassify its UFO archive. 86 case files · ~1,900 pages spanning 1962-1995 were released under General Alfredo Chamorro Chapinal . The files are held at the Archivo Histórico del Ejército del Aire. Source: ejercitodelaire.defensa.gob.es ."
      },
      {
        "tag": "h2",
        "text": "Every official entry-point."
      },
      {
        "tag": "p",
        "text": "Cards below deep-link into the official catalogs and institutional pages. Where direct PDFs were reachable they're mirrored locally; everything else opens on the live source."
      }
    ],
    "links": [
      {
        "href": "https://ejercitodelaire.defensa.gob.es/",
        "label": "ejercitodelaire.defensa.gob.es"
      }
    ],
    "records": [],
    "relatedCases": [
      "manises"
    ]
  },
  "uk": {
    "slug": "uk",
    "title": "UK · The National Archives — MoD UFO Files",
    "description": "The UK's Ministry of Defence UFO files at The National Archives, Kew. 52,000+ pages transferred 2008–2017.",
    "paras": [
      {
        "tag": "p",
        "text": "The British Ministry of Defence (MoD) ran an official UFO desk from 1950 until December 2009 , when the unit was closed and its files committed to The National Archives (TNA) at Kew. The release programme that followed — coordinated by TNA's UFO project — declassified roughly 60,000 pages across 208 file series , covering 1947–2009 reports from civilians, RAF stations, NATO allies, and air-traffic-control units."
      },
      {
        "tag": "h2",
        "text": "What MoD did and did not do (verbatim, MoD statement, Dec 2009)"
      },
      {
        "tag": "p",
        "text": "\"In over 50 years, no reported UFO sighting has revealed any evidence of a potential threat to the United Kingdom. The MoD has no opinion on the existence or otherwise of extraterrestrial life. However, in the absence of any evidence of a threat, the Department does not investigate sightings of UFOs in order to identify them.\""
      },
      {
        "tag": "p",
        "text": "DEFE 24/1948 — Rendlesham Forest, December 1980 . The most-cited file in the corpus. AIR 2/19061, AIR 16/1199, AIR 20/9994 — RAF reports and intercept logs. DEFE 31 — Defence Intelligence Staff files; includes the 2000 Condign report (commissioned by DIS \"to provide an intelligence assessment of UAP\"). HO 305 — Home Office records, including witness correspondence forwarded by police."
      },
      {
        "tag": "h2",
        "text": "The Condign Report (2000)"
      },
      {
        "tag": "p",
        "text": "A 460-page classified DIS report, declassified May 2006 under FOIA request. Its conclusion: \"That UAP exist is indisputable. Credited with the ability to display a number of reported phenomena, no evidence exists to suggest that the phenomena seen are hostile or under any type of control, other than that of natural physical forces.\" Condign attributes the bulk of UAP observation to \"buoyant atmospheric plasmas\" — a hypothesis that remains contested."
      },
      {
        "tag": "p",
        "text": "Between 2008 and 2013, TNA released the MoD files in tranches, each accompanied by an explanatory podcast (Dr David Clarke, TNA's UFO consultant) and a public-friendly micro-site. The micro-site at nationalarchives.gov.uk/ufos/ remains the most-cited national-archives UAP portal globally."
      },
      {
        "tag": "li",
        "text": "Rendlesham Forest (Dec 1980)"
      },
      {
        "tag": "li",
        "text": "Rendlesham (UK MoD, 1980)"
      },
      {
        "tag": "li",
        "text": "Operação Prato (FAB, 1977)"
      },
      {
        "tag": "li",
        "text": "Phoenix Lights (USAF, 1997)"
      },
      {
        "tag": "p",
        "text": "The Ministry of Defence's UFO desk and its public hotline ran from 1950 to 2009. On closure the surviving files — 52,000+ pages across the AIR, DEFE and PREM record groups — were transferred to The National Archives at Kew in successive tranches between 2008 and 2017. All are digitised and free to view via Discovery . Reusable under the Open Government Licence v3 . Source: TNA UFO Reports ."
      },
      {
        "tag": "h2",
        "text": "Featured cases — deep-dive stories"
      },
      {
        "tag": "h2",
        "text": "Every DEFE / AIR / PREM file with a UFO bearing."
      },
      {
        "tag": "p",
        "text": "Hand-picked highlights from TNA's UFO topic page plus deep-links into Discovery for the full collection. The press release PDF below is local; everything else loads on Discovery itself."
      }
    ],
    "links": [
      {
        "href": "https://www.nationalarchives.gov.uk/ufos/",
        "label": "www.nationalarchives.gov.uk"
      },
      {
        "href": "https://discovery.nationalarchives.gov.uk/",
        "label": "Discovery"
      },
      {
        "href": "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/",
        "label": "Open Government Licence v3"
      },
      {
        "href": "https://www.nationalarchives.gov.uk/explore-the-collection/explore-by-time-period/postwar/ufo-reports/",
        "label": "TNA UFO Reports"
      }
    ],
    "records": [],
    "relatedCases": [
      "cosford",
      "rendlesham"
    ]
  },
  "nz": {
    "slug": "nz",
    "title": "New Zealand · NZDF",
    "description": "The mission, history, and public record of New Zealand · NZDF, as published by the source agency. Verbatim official-source text mirrored from www.nzdf.mil.nz.",
    "paras": [
      {
        "tag": "p",
        "text": "The New Zealand Defence Force (NZDF) released its UFO files in December 2010 following a sustained Official Information Act (OIA) request by researcher Bryan Dickeson. The release covers correspondence, sighting reports, and the famous Kaikoura Lights event of 1978–79 — the only case in NZ history where the Royal New Zealand Air Force scrambled aircraft and recorded UAP on military film."
      },
      {
        "tag": "h2",
        "text": "Kaikoura Lights — December 1978"
      },
      {
        "tag": "p",
        "text": "On 21 December 1978 , a Safe Air Argosy freighter flying Wellington → Christchurch reported multiple unidentified lights. The next night a TV news crew on a second Argosy recorded approximately 23 seconds of 16 mm motion film showing bright objects manoeuvring at apparent high speed. Wellington ATC simultaneously logged unknown radar returns. The NZDF + RNZAF formally investigated; the case remains officially open."
      },
      {
        "tag": "p",
        "text": "Following the 2010 OIA release, the NZDF UFO files comprise roughly 2,000 pages from 1952 onward, including police-forwarded civilian reports, RNZAF intercept logs, and government correspondence with foreign air forces (USAF, RAAF). The complete release is published at nzdf.mil.nz and mirrored in part by the National Library of New Zealand."
      },
      {
        "tag": "h2",
        "text": "Verbatim — NZDF statement on the release, 2010"
      },
      {
        "tag": "p",
        "text": "\"The New Zealand Defence Force has released its files on reported sightings of unidentified flying objects… in keeping with the spirit of the Official Information Act, where there is no compelling reason to withhold the material.\""
      },
      {
        "tag": "li",
        "text": "Rendlesham (UK MoD, 1980)"
      },
      {
        "tag": "li",
        "text": "Operação Prato (FAB, 1977)"
      },
      {
        "tag": "li",
        "text": "Phoenix Lights (USAF, 1997)"
      }
    ],
    "links": [
      {
        "href": "https://www.nzdf.mil.nz/",
        "label": "www.nzdf.mil.nz"
      }
    ],
    "records": [
      {
        "title": "NZDF — UAP/UFO/USO OIA response (2023-4763)",
        "desc": "NZDF's response to a 2023 OIA request on contemporary UAP/UFO/USO reporting procedure. Confirms NZDF no longer maintains a UFO file but redirects to Civil Aviation Authority.",
        "date": "Jul 2023",
        "agency": "NZDF",
        "href": "https://assets.realufo.org/pdfs/nz/OIA-2023-4763_UAP-UFO-USO.pdf",
        "source": "https://www.nzdf.mil.nz/assets/Uploads/DocumentLibrary/OIA-2023-4763_UAP-UFO-USO.pdf"
      },
      {
        "title": "NZDF — UFO/UAP reporting OIA response (2024-5199)",
        "desc": "More recent OIA response on NZDF's UFO/UAP reporting practices — clarifies the post-2010 division of responsibility between NZDF and the Civil Aviation Authority.",
        "date": "2024",
        "agency": "NZDF",
        "href": "https://assets.realufo.org/pdfs/nz/OIA-2024-5199-UFO-and-UAP-Reporting.pdf",
        "source": "https://www.nzdf.mil.nz/assets/Uploads/DocumentLibrary/OIA-2024-5199-UFO-and-UAP-Reporting.pdf"
      },
      {
        "title": "National Library of NZ — UFO files record",
        "desc": "National Library catalog entry for the NZDF UFO file collection — the public-access master record.",
        "date": "",
        "agency": "National Library of NZ",
        "href": "https://natlib.govt.nz/records/22979464",
        "source": "https://natlib.govt.nz/records/22979464"
      },
      {
        "title": "AIR 1080/6/897 — Kaikoura 1978 file (PDF)",
        "desc": "The complete RNZAF file on the 1978 Kaikoura sightings — the most famous unexplained case in NZ aviation history.",
        "date": "1978-1981",
        "agency": "RNZAF",
        "href": "https://github.com/hectorchanht/war-gov-ufo-release/releases/download/pdfs-v1/AIR-1080-6-897-Volume-1-1978-1981.pdf",
        "source": "https://www.sunrisepage.com/ufo/files/government/NewZealand/AIR-1080-6-897-Volume-1-1978-1981.pdf"
      },
      {
        "title": "Archives New Zealand — homepage",
        "desc": "Search the full Archway catalog at Archives NZ for AIR 39, AIR 1080, ABFK and related series.",
        "date": "",
        "agency": "Archives NZ",
        "href": "https://www.archives.govt.nz/",
        "source": "https://www.archives.govt.nz/"
      }
    ],
    "relatedCases": [
      "kaikoura"
    ]
  },
  "uruguay": {
    "slug": "uruguay",
    "title": "Uruguay · CRIDOVNI",
    "description": "The mission, history, and public record of Uruguay · CRIDOVNI, as published by the source agency. Verbatim official-source text mirrored from www.fau.mil.uy.",
    "paras": [
      {
        "tag": "p",
        "text": "Uruguay's Comisión Receptora e Investigadora de Denuncias de Objetos Voladores No Identificados (CRIDOVNI) is the world's longest continuously-operating air-force-hosted UAP investigation programme in continuous service since 1979 . Active under Comando General de la Fuerza Aérea Uruguaya (FAU) , CRIDOVNI investigates civilian and military reports across Uruguay's airspace, publishes annual statistics, and maintains a public reporting hotline at the FAU's Carrasco International Airport office."
      },
      {
        "tag": "h2",
        "text": "Mission (verbatim, FAU charter)"
      },
      {
        "tag": "p",
        "text": "\"La CRIDOVNI tiene por misión recibir e investigar las denuncias relativas a objetos voladores no identificados que pudieran constituir un peligro para la aeronavegación, así como difundir los resultados de sus investigaciones de acuerdo con la legislación vigente.\""
      },
      {
        "tag": "p",
        "text": "11-member panel under FAU command, including aeronautical engineers, an astronomer from the Departamento de Astronomía of the Universidad de la República, a meteorologist from INUMET, and a senior FAU intelligence officer. Reports are accepted by phone, in person at Carrasco, or via web form."
      },
      {
        "tag": "h2",
        "text": "Notable case classifications"
      },
      {
        "tag": "p",
        "text": "CRIDOVNI uses a four-tier system similar to GEIPAN: natural (atmospheric/astronomical), artificial (aircraft/satellite/balloon), inconcluso (insufficient data), and sin identificación (unidentified after exhaustive investigation). The 2019 public summary listed ~30% of cumulative cases as sin identificación ."
      },
      {
        "tag": "li",
        "text": "Rendlesham (UK MoD, 1980)"
      },
      {
        "tag": "li",
        "text": "Operação Prato (FAB, 1977)"
      },
      {
        "tag": "li",
        "text": "Phoenix Lights (USAF, 1997)"
      }
    ],
    "links": [
      {
        "href": "https://www.fau.mil.uy/cridovni/",
        "label": "www.fau.mil.uy"
      }
    ],
    "records": [
      {
        "title": "Fuerza Aérea Uruguaya — homepage",
        "desc": "FAU's institutional site. CRIDOVNI announcements appear here as press releases rather than on a dedicated portal.",
        "date": "",
        "agency": "FAU",
        "href": "https://www.fau.mil.uy/",
        "source": "https://www.fau.mil.uy/"
      },
      {
        "title": "Ministerio de Defensa Nacional — Uruguay",
        "desc": "Parent ministry — Defence-policy publications and CRIDOVNI-related ministerial communiqués.",
        "date": "",
        "agency": "Ministerio de Defensa Nacional",
        "href": "https://www.gub.uy/ministerio-defensa-nacional/",
        "source": "https://www.gub.uy/ministerio-defensa-nacional/"
      },
      {
        "title": "Archivo General de la Nación — Uruguay",
        "desc": "Uruguay's national archive — long-term custodian of CRIDOVNI and FAU records once declassified.",
        "date": "",
        "agency": "AGN",
        "href": "https://www.gub.uy/archivo-general-nacion/",
        "source": "https://www.gub.uy/archivo-general-nacion/"
      }
    ],
    "relatedCases": []
  }
};

export const COUNTRY_SLUGS = Object.keys(COUNTRY_ARCHIVES);

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function countryArchiveHtml(slug: string): string | null {
  const c = COUNTRY_ARCHIVES[slug];
  if (!c) return null;
  const parts: string[] = [];
  if (c.description) parts.push(`<p>${esc(c.description)}</p>`);
  for (const p of c.paras) {
    if (p.tag === "h2" || p.tag === "h3") parts.push(`<h2>${esc(p.text)}</h2>`);
    else if (p.tag === "li") parts.push(`<ul><li>${esc(p.text)}</li></ul>`);
    else parts.push(`<p>${esc(p.text)}</p>`);
  }
  if (c.records.length) {
    parts.push("<h2>Records in this archive</h2><ul>");
    for (const r of c.records) {
      const meta = [r.agency, r.date].filter(Boolean).join(" · ");
      const title = r.href ? `<a href="${esc(r.href)}">${esc(r.title)}</a>` : esc(r.title);
      parts.push(`<li>${title}${meta ? ` <span>— ${esc(meta)}</span>` : ""}${r.desc ? `<br><span>${esc(r.desc)}</span>` : ""}</li>`);
    }
    parts.push("</ul>");
  }
  if (c.relatedCases.length) {
    parts.push("<h2>Case files</h2><ul>");
    for (const s of c.relatedCases) parts.push(`<li><a href="/case/${esc(s)}">${esc(s.replace(/-/g, " "))}</a></li>`);
    parts.push("</ul>");
  }
  if (c.links.length) {
    parts.push("<h2>Official sources</h2><ul>");
    for (const l of c.links) parts.push(`<li><a href="${esc(l.href)}">${esc(l.label)}</a></li>`);
    parts.push("</ul>");
  }
  const others = COUNTRY_SLUGS.filter((s) => s !== slug)
    .map((s) => `<a href="/archive/${s}">${esc(COUNTRY_ARCHIVES[s].title)}</a>`)
    .join(" · ");
  parts.push(`<h2>Other country archives</h2><p>${others}</p>`);
  return parts.join("\n");
}
