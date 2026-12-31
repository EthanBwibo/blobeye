# 2004 GD "blobeye" STI: drivetrain and exhaust research

Researched 2026-12-31. Quotes are kept under 15 words; everything else is paraphrase.
Primary sources reached: Subaru Japan (FHI) press releases for 2002-11, 2004-06 and 2005-06; the Subaru of America (SOA) US Impreza brochures for 2004–2007 (scans hosted on auto-brochures.com, text pulled out with pdftotext); and the SOA press release of 2014-02-23 on Symmetrical AWD.

Site convention used: cylinders 1 and 3 on the right bank, 2 and 4 on the left; cylinder 1 front-right as seen from the driver's seat. Haltech's EJ25 page uses the same numbering (https://support.haltech.com/portal/en/kb/articles/ej25-engine). The search tool's summary said so; I did not open the page directly.

---

## Q1. Unequal-length (UEL) headers: which bank has the longer runners?

### Answer
- **US EJ257 (2004 STI): cylinders 2 and 4 (left bank) have the longer runners.** The site's model is correct. Confidence: **medium**. A specialist source says so outright, and the packaging agrees with it: the left bank's pipes cross under the engine to join the right bank near the turbo inlet. I found no Subaru document that states it.
- **JDM EJ207 (2004 STI): there is no "long bank".** From the November 2002 change (Applied C) the JDM STi had a factory equal-length 4-2 manifold that pairs cylinders 1–2 and 3–4 and feeds a twin-scroll turbo (see Q2). If the site's UEL model is applied to the JDM car, it is wrong. Confidence: **high**, from a Subaru primary source.
- **How unequal:** **unresolved.** I found no published OEM runner lengths.

### Claims and sources
| Claim | Source | Confidence / why |
|---|---|---|
| Runners for cylinders 2 and 4 are "significantly longer" on the EJ WRX/STI factory header | Crawford Performance (Subaru cylinder-head specialist), https://crawfordperformance.com/blogs/news/unequal-length-headers-pros-cons | Medium. A specialist vendor's tech article, not a Subaru document. |
| Cylinder 4 has the longest runner and cylinder 2 the second longest; their higher EGTs are linked to ringland failures on 2 and 4 | NASIOC forum thread, https://forums.nasioc.com/forums/showthread.php?t=1870384 (the search snippet only; the page returned 403 when fetched) | Low on its own, though it agrees with Crawford. **Forum post.** |
| One bank's pipe runs under the engine and joins the other bank "mere inches" from the turbo inlet | Jalopnik, https://jalopnik.com/1933843/subaru-unequal-header-length-exhaust-sound/ | Medium for the geometry. The article does not name the bank. |
| Contrary claim: cylinders 1 and 3 are the longer pair | A reader comment on Car Throttle, https://www.carthrottle.com/posts/subaru-boxer-rumble-exhaust-explained | Low. An uncorroborated reader comment, and it contradicts the specialist source. Disregard it. |
| GrimmSpeed's aftermarket UEL header: each bank's runners are equal to each other, and one bank is about 1.5× the length of the other | GrimmSpeed product page (search snippet; the page returned HTTP 429 when fetched), https://www.grimmspeed.com/products/unequal-length-header-04-21-sti-02-14-wrx-04-13-forester-xt-05-09-legacy-gt-05-09-outback-xt | Low as evidence for the **OEM** part. This is GrimmSpeed's own design, which imitates the stock sound. It does not give OEM dimensions. |

### Unresolved
- Actual OEM EJ257 runner lengths (in mm) or a ratio. Neither Subaru nor any specialist I could reach publishes them.
- No Subaru service manual or parts diagram was reached to confirm on paper which bank is long. The answer rests on a specialist source plus the packaging reasoning.

---

## Q2. Did JDM GD STIs have equal-length headers and a twin-scroll turbo? From when?

### Answer
- **Yes, from the 1 November 2002 change (Applied C).** Subaru's own release for the JDM WRX STi and STi spec C describes an equal-length 4-2 exhaust with cylinders 1–2 and 3–4 paired, plus a twin-scroll turbo. It quotes peak torque as 394 N·m (40.2 kg·m). Confidence: **high** (Subaru primary source).
- The layout continued through Applied C to G (2002-11 to 2007-06), so it covers the 2004 JDM cars. Neither the June 2004 nor the June 2005 release mentions a change to the manifold. Aftermarket twin-scroll manifold fitment lists cover GDB C through G. Confidence: **medium-high**. Continuity is inferred from the releases saying nothing and from parts fitment, not from a Subaru statement.
- Applied A/B (2000-08 to 2002-10) did **not** have it. Motor Magazine calls the 2002 manifold Subaru's first equal-length unit. Confidence: **medium-high**.
- **Non-JDM GD STIs:** the **US EJ257 cars (2004–2007) did not have it.** They used the unequal-length header and a single-scroll turbo. For **UK, European and Australian EJ207 STis: unresolved, though they probably did not** (see below).

### Claims and sources
| Claim | Source | Confidence / why |
|---|---|---|
| A 4-2 equal-length exhaust pairing cylinders 1–2 and 3–4 to cut exhaust interference; a twin-scroll turbo with the exhaust path split in two; 394 N·m; on sale 2002-11-01 | FHI/Subaru Japan press release, 2002-11-01, https://www.subaru.co.jp/news/archives/02_10_12/02_11_01.htm. Short quote: 「4-2集合等長エキゾーストを採用」 | High. Subaru primary source. |
| Described as Subaru's "first" equal-length manifold, with the rev limit raised to 8000 rpm, 280 PS and 394 N·m; GDB on sale 2002-11 | Motor Magazine (JP), https://web.motormagazine.co.jp/_ct/17276352. Short quote: 「スバル初の等長エキゾーストマニホールド」 | Medium-high. Reputable Japanese motoring press that agrees with the Subaru release. |
| The June 2004 (Applied E) and June 2005 (Applied F) JDM releases do not mention the manifold or turbo | https://www.subaru.co.jp/news/archives/04_04_06/04_06_08.htm ; https://www.subaru.co.jp/news/archives/05_04_06/05_06_16.html | High that the releases are silent on it. This only supports continuity indirectly. |
| Aftermarket twin-scroll manifolds are listed for GD C/D and GD E/F/G with the EJ207 | Tomei catalogue, https://tomei-p.co.jp/catalogue/grgv-exmani | Medium. A specialist's fitment table. |
| The US STI got the EJ257 "rather than the twin scroll turbo 2.0 L engine sold elsewhere" | Wikipedia, Impreza (2nd gen), https://en.wikipedia.org/wiki/Subaru_Impreza_(second_generation) (no footnote on that sentence) | Medium for the US. It agrees with the UEL fitment of US EJ257 headers (GrimmSpeed and others list 2004+ STI UEL). |
| UK/AU/EU EJ207 cars were single-scroll | Seller listings (e.g. a genuine Subaru downpipe listed as "single scroll only, not JDM twin scroll", https://www.ebay.de/itm/272706407762) and an i-club forum thread, https://www.i-club.com/forums/hawaii-43/twin-scroll-not-216443/ | Low. **Seller listings and forum posts, with no primary corroboration.** |

### Unresolved
- The factory manifold and turbo type for UK, European and Australian GD STis (EJ207 export spec). No Subaru or reputable press source was found. GoAuto's August 2004 report on the Australian STi says only that the engine was unchanged at 195 kW / 343 N·m, which is lower than the JDM's 394 N·m (https://www.goauto.com.au/new-models/subaru/impreza/subaru-sti-updates-face-new-threat/2004-08-25/2098.html). That is consistent with a different turbo spec but does not prove it.
- A Subaru statement that the equal-length manifold carried through Applied G unchanged.

---

## Q3. Differentials of the 2004 STI (US and JDM) and model-year changes

### US-market (SOA brochures; primary)
| Model year | Centre (DCCD) | Front | Rear | Source |
|---|---|---|---|---|
| 2004 | A planetary centre diff "with an electronically managed continuously variable transfer clutch". Manual and auto modes. | "Suretrac limited-slip front differential" | "mechanical limited-slip rear differential" | 2004 US Impreza brochure, https://www.auto-brochures.com/makes/Subaru/Impreza/Subaru_US%20Impreza_2004.pdf |
| 2005 | A planetary gear-type centre diff plus an electronically managed **multi-plate** transfer clutch, normally split 35:65 front:rear | "helical-type limited-slip front differential" (described as sensing left-to-right torque difference) | Mechanical LSD | 2005 US brochure, https://www.auto-brochures.com/makes/Subaru/Impreza/Subaru_US%20Impreza_2005.pdf |
| 2006 | Adds "a mechanical limited-slip differential" to the clutch and planetary set. Normal split becomes **41:59**, and a steering-angle input is added. | Helical-type LSD | Mechanical LSD | 2006 US brochure, https://www.auto-brochures.com/makes/Subaru/Impreza/Subaru_US%20Impreza_2006.pdf |
| 2007 | As in 2006 (41:59, mechanical LSD + clutch + planetary) | Helical-type LSD | **"Torsen® limited-slip rear differential"** | 2007 US brochure, https://www.auto-brochures.com/makes/Subaru/Impreza/Subaru_US%20Impreza_2007.pdf |

Confidence for the US: **high.** These are SOA's own brochures and spec pages, read from the PDF text layer. Notes:
- The DCCD clutch: SOA calls it "electronically managed". Subaru Japan calls it 電磁式LSD (electromagnetic LSD) in its 2005 release: 「従来の電磁式LSDに加え」. "Planetary gear plus electromagnetically actuated multi-plate clutch" is therefore correct for 2004.
- Suretrac (2004 wording) and "helical" (2005+ wording) probably describe the same front unit under two names. Subaru Japan notes that SURETRAC is a registered trademark of the UK firm Automotive Products. The search tool reported that the 2004 SOA launch release, reposted on ConceptCarz, calls the Suretrac "gearless", but I could not open that page to check (it timed out). Whether the 2004 and 2005 front units are identical hardware is **unresolved**.
- GoAuto reports that the Australian MY05 STi gained a "new front helical limited slip differential" (https://www.goauto.com.au/new-models/subaru/impreza/subaru-sti-updates-face-new-threat/2004-08-25/2098.html). It gives the DCCD manual range as locked 50:50 through to 35:65.

### JDM (Subaru Japan press releases; primary)
| Change | What changed | Source |
|---|---|---|
| 2002-11 (Applied C) | DCCD with auto mode, which Subaru calls its first electronically controlled 4WD on a manual car. It was standard on the spec C 17-inch car and a factory option on the WRX STi. Front SURETRAC LSD and rear **mechanical** LSD had their capacity increased (standard on spec C, factory option on STi). | https://www.subaru.co.jp/news/archives/02_10_12/02_11_01.htm |
| 2004-06-08 (Applied E, the 2004 JDM car) | Front diff now a **helical LSD**: 「フロントデファレンシャルギヤに、ヘリカルLSDを採用」. DCCD auto mode gains a yaw-rate sensor. | https://www.subaru.co.jp/news/archives/04_04_06/04_06_08.htm |
| 2005-06-16 (Applied F) | A **torque-sensing mechanical LSD** is added to the DCCD alongside the existing electromagnetic LSD; a steering-angle sensor is added; the planetary base split changes to **41:59**; torque rises to 422 N·m | https://www.subaru.co.jp/news/archives/05_04_06/05_06_16.html |

Confidence for the JDM: **high** for the changes listed, since these are Subaru's own releases. Two cautions:
- The 2002 release makes DCCD-with-auto-mode and the front/rear LSDs a **factory option on the plain WRX STi**. Exactly what a base JDM STi had without the option is **unresolved**.
- The 2004 JDM centre diff was therefore a planetary diff plus an electromagnetic clutch, with **no** mechanical LSD; that arrived in June 2005. The front was helical from Applied E (June 2004), or SURETRAC on Applied C/D. The rear was a mechanical (clutch-type) LSD as of 2002.
- The common belief that "the mechanical centre LSD arrived in 2004" is wrong for both markets. It came in **June 2005 in Japan (Applied F)** and in **MY2006 in the US**.
- Torsen rear: confirmed for the US from MY2007. The JDM GRB (2007-10) release says the rear "employs the Torsen LSD" (https://www.subaru.co.jp/en/news/archives/press/2007/07_10_24e.html). When, or whether, the JDM GD STI switched its rear to Torsen is **unresolved**.
- I found no support for a "ball-bearing" front diff in the JDM GD. The 2007 GRB release describes its front as a "torque-sensitive LSD", but that is the next generation.

### Unresolved
- JDM GD rear diff type after 2002 (mechanical clutch vs Torsen), by Applied model.
- Whether the 2004 US Suretrac and the 2005+ "helical" front LSD are the same part. A parts-catalogue lookup would settle it.
- Whether a JDM base WRX STi (non-spec C) without the factory option had DCCD auto mode or front and rear LSDs.
- The supercars.net repost of the 2006 SOA text says the mechanical LSD replaced a "hydraulically controlled unit" (https://www.supercars.net/blog/2006-subaru-impreza-wrx-sti). This conflicts with the SOA brochure and the Subaru Japan release, which both say the mechanical LSD was **added** to the electronic/electromagnetic clutch. I treat the repost as an error.

---

## Q4. What Subaru means by "Symmetrical All-Wheel Drive"

### Answer
Yes, broadly. In Subaru's own description, the boxer engine is mounted **longitudinally**, with the transmission directly behind it in line and inside the wheelbase. Drive runs in a near-straight line to the rear diff, and the layout is close to symmetrical left to right, which Subaru says gives good balance. Subaru also treats the full-time AWD system as part of the package, so it is not only a layout claim. Confidence: **high** (Subaru's own press release and brochure).

### Short Subaru quotes
- "This symmetrical, uniform layout also provides excellent left-right balance." (SOA press release, 2014-02-23, https://media.subaru.com/pressrelease/580/1/subaru-offers-four-versions-symmetrical-all-wheel-drive)
- "Mounting the BOXER engine longitudinally allows the transmission to be located directly behind it". This is the start of a longer sentence; the rest says the transmission sits within the wheelbase. (Same release.)
- "Torque travels in a straight, near-horizontal line to the rear differential" (Same release.)
- "drivetrain components positioned along a longitudinal axis" (2005 SOA Impreza brochure, period-correct for the GD; the sentence goes on to say "between the vehicle axles for optimum balance and control"; https://www.auto-brochures.com/makes/Subaru/Impreza/Subaru_US%20Impreza_2005.pdf)

### Unresolved
- None for the definition. The 2014 release postdates the GD car, but the 2005 brochure gives the same idea in period wording.
