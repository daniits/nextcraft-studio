"""'Can I apply?': decides whether a candidate living in Pakistan can realistically apply.

Result is one of:
  open        remote worldwide / Pakistan / a region that includes Pakistan, or on-site in Pakistan
  visa        visa sponsorship or relocation is offered
  restricted  limited to other countries, needs local work rights, or says no sponsorship
  unclear     nothing decisive in the post (common for Gulf on-site roles)
The reason always quotes the words the decision was based on, so the user can check it.
"""
import re

from .textutil import snippet

HOME_COUNTRY = "pakistan"
PK_CITIES = r"lahore|karachi|islamabad|rawalpindi|faisalabad|multan|peshawar"
GULF = r"dubai|abu dhabi|sharjah|uae|united arab emirates|riyadh|jeddah|dammam|saudi|ksa|doha|qatar|kuwait|bahrain|manama|muscat|oman"

RESTRICT_PATTERNS = [
    r"\b(us|u\.s\.|usa|united states|uk|u\.k\.|eu|europe|canada|latam|americas|north america)[- ]?(only|based only|residents? only)(?!\w)",
    r"\bonly (open to|for|accepting)( candidates?)?( from| in| based in)? (the )?(us|u\.s\.|usa|united states|uk|eu|europe|canada|latam|americas)(?!\w)",
    r"\bmust (be|reside|live)( located| based)? in (the )?(us|u\.s\.|usa|united states|uk|eu|europe|canada|latam|americas|north america)(?!\w)",
    r"\b(right|eligib\w*|authori[sz]ed|authori[sz]ation) to work in (the )?(us|u\.s\.|usa|united states|uk|u\.k\.|eu|europe|canada|australia)(?!\w)",
    r"\b(no|not|unable to|cannot|can't|do not|does not|don't) (offer |provide )?(visa )?sponsor(ship)?(?!\w)",
    r"\bsponsorship (is )?not (available|offered|provided)(?!\w)",
    r"\b(us|u\.s\.) (citizens?|persons?)(?!\w)",
    r"\bsecurity clearance(?!\w)",
    r"\banywhere in (the )?(us|u\.s\.|usa|united states|uk|u\.k\.|eu|europe|canada|americas|latam)(?!\w)",
    r"\b(saudi|emirati|uae|qatari|kuwaiti) nationals?( only)?(?!\w)",
]
VISA_PATTERNS = [
    r"\bvisa sponsorship (is )?(available|provided|offered|possible)\b",
    r"\b(we|will|can|happy to) sponsor (your |a |the |work |h-?1b |employment )*visas?\b",
    r"\bsponsor(ship)? (your |a |the )?(work )?visa\b",
    r"\bvisas? (provided|included|support|covered|assistance)\b",
    r"\bvisa\s*(and|&|/|\+)\s*relocation\b",
    r"\brelocation\s*(and|&|/|\+)\s*visa\b",
]
# Relocation help alone is often only for moves inside the same country, so it is not proof of a visa.
RELOCATION_PATTERNS = [
    r"\brelocation (package|support|assistance|provided|available|covered)\b",
    r"\bwe (help|support) (with )?relocation\b",
]
# "not eligible for relocation assistance", "no visa support": the words appear, but as a no.
NEGATED = r"\b(not|no|without|ineligible|unable to|cannot|can't|don't|do not|does not)\b[^.;\n]{0,30}$"
# "used by 24,000 businesses worldwide" describes the company, not where you may work from.
ABOUT_COMPANY = r"\b(businesses|customers|users|companies|clients|teams|offices|countries|people|brands|employees|members|merchants|developers)\s*$"
# "our worldwide customers", "global brands": the same, with the noun after the word.
ABOUT_COMPANY_AFTER = (r"^[\s-]*(\w+\s+)?(businesses|customers|users|companies|clients|teams|offices|countries|people|brands|"
                       r"employees|members|merchants|developers|audience|community|footprint|presence|leader|scale|brand)\b")
OTHER_PLACES = (
    r"\b(us|u\.s\.?|usa|united states|americas?|north america|latam|latin america|canada|uk|u\.k\.|united kingdom|england|"
    r"london|europe|eu|germany|france|spain|portugal|netherlands|ireland|poland|romania|brazil|mexico|argentina|colombia|"
    r"india|philippines|australia|new zealand|japan|singapore|california|new york|nyc|texas|seattle|san francisco|boston|"
    r"austin|chicago|toronto|vancouver|berlin|paris|amsterdam|dublin|korea|south korea|china|hong kong|taiwan|vietnam|"
    r"thailand|malaysia|indonesia|israel|turkey|south africa|nigeria|kenya|egypt|italy|sweden|norway|denmark|finland|"
    r"switzerland|austria|belgium|czech|estonia|latvia|lithuania|slovenia|greece|hungary|bulgaria|croatia|serbia|ukraine|"
    r"chile|peru|uruguay|costa rica)(?!\w)"
)
US_HINTS = [
    r"401\(k\)", r"\bw-?2\b", r"\b(u\.s\.|us|united states) (based|residents?|time ?zones?|hours|benefits|citizens?)\b",
    r"\b(eligible|authori[sz]ed|authori[sz]ation) to work\b", r"\bwork authori[sz]ation\b",
    r"\b(pst|pdt|est|edt|cst|pacific|eastern|central) (time|hours|time ?zone)\b",
    r"\bnorth america\b", r"\b(us|u\.s\.|canada)-only\b", r"\bremote within (the )?(us|u\.s\.|united states|canada)\b",
]
OPEN_PATTERNS = [
    r"\b(worldwide|anywhere in the world|work from anywhere|anywhere|global(ly)? remote|remote[- ]global|fully distributed)\b",
    rf"\b{HOME_COUNTRY}\b",
    r"\b(asia|apac|south asia)\b",
    r"\b(utc|gmt)\s?\+\s?5\b",
]


def _first(patterns: list[str], text: str, skip_before: str | None = None, skip_after: str | None = None):
    """First match of any pattern; skip a match whose preceding words match skip_before, or whose
    following words match skip_after."""
    for p in patterns:
        for m in re.finditer(p, text, flags=re.I):
            if skip_before and re.search(skip_before, text[max(0, m.start() - 60):m.start()], flags=re.I):
                continue
            if skip_after and re.search(skip_after, text[m.end():m.end() + 40], flags=re.I):
                continue
            return m
    return None


def _location_is_elsewhere(location: str) -> bool:
    """Location field names specific places and none of them is Pakistan or 'anywhere'."""
    loc = location.lower().strip()
    if not loc or loc in {"remote", "remote job", "not stated", "n/a"}:
        return False
    # "Fully remote", "Remote (distributed)", "Home based": says how, not where.
    if re.fullmatch(r"[\s(),/|·–-]*((fully|100%|remote|distributed|flexible|home[- ]based|work from home|wfh|job)[\s(),/|·–-]*)+", loc):
        return False
    if re.search(rf"{HOME_COUNTRY}|{PK_CITIES}|worldwide|anywhere|global|asia|apac|emea", loc):
        return False
    return True


def check(title: str, location: str, description: str, location_list: list[str] | None = None) -> tuple[str, str]:
    location = location or ""
    head = f"{title}\n{location}"
    body = description or ""
    text = f"{head}\n{body}"

    # Explicit restriction wins over everything: "no sponsorship", "US only", "right to work in the UK".
    m = _first(RESTRICT_PATTERNS, text)
    if m:
        return "restricted", f'"{snippet(text, m.start(), m.end())}"'

    # Structured location list (Himalayas): empty means anywhere.
    if location_list is not None:
        names = [x.strip() for x in location_list if x and x.strip()]
        if not names:
            return "open", "No location restriction listed (open worldwide)"
        if any(HOME_COUNTRY in n.lower() for n in names):
            return "open", f"Pakistan is in the allowed locations: {', '.join(names[:8])}"
        return "restricted", f"Only open to: {', '.join(names[:8])}"

    m = _first(VISA_PATTERNS, text, NEGATED)
    if m:
        quote = f'"{snippet(text, m.start(), m.end(), 40)}"'
        # "We can sponsor visas to Germany; for any other country, you need the right to work": a visa, but
        # only when the job is in that country.
        only = re.match(r"\s*(?:work\s+)?(?:visas?\s+)?(?:to|in|for)\s+(?:the\s+)?([A-Z][a-z]+(?: [A-Z][a-z]+)?)"
                        r"(?=[^.]{0,80}\b(?:only|other countr))", text[m.end():m.end() + 140])
        if only and only.group(1).lower() not in location.lower():
            return "restricted", f"Visa sponsorship only for {only.group(1)}, and this job is in \"{location}\": {quote}"
        return "visa", quote
    reloc = _first(RELOCATION_PATTERNS, text, NEGATED)

    if re.search(rf"\b({HOME_COUNTRY}|{PK_CITIES})\b", head, flags=re.I):
        return "open", f'Location mentions Pakistan: "{location or title}"'

    # The title names the countries: "Engineer (Japan, Singapore)", "Lead (Remote Europe)", "(Based in Singapore)".
    for paren in re.findall(r"\(([^)]{2,80})\)", title):
        if re.search(OTHER_PLACES, paren, re.I) and not re.search(r"worldwide|anywhere|global|asia|apac|emea", paren, re.I):
            return "restricted", f'Title limits the role to "{paren}"'

    # Hybrid / on-site in another country, even when the title says "APAC" or the location also says "remote".
    if (re.search(r"\b(hybrid|on[- ]?site|onsite|in[- ]office)\b", location, re.I)
            and not re.search(GULF, location, re.I) and _location_is_elsewhere(location)):
        return "restricted", f'On-site / hybrid role: "{location}"'

    # The location names other countries next to a region: "Germany (Remote) · EMEA", "Hong Kong; Singapore;
    # Sydney · APAC", or "Singapore" under an "(Asia-Pacific)" title. The region does not make Pakistan eligible.
    # Relocation offers are left to the relocation rule below. An Asia region listed as one of the places
    # ("APAC - Remote; Kuala Lumpur", "Europe, Asia-Pacific, the U.S.") still includes Pakistan; a region tag
    # appended after the cities ("Hong Kong; Singapore · APAC") does not.
    places = re.sub(r"\s*[·�]\s*(apac|emea|amer|americas|asia[- ]pacific)\s*$", "", location, flags=re.I)
    if (not reloc and re.search(OTHER_PLACES, location, re.I)
            and not re.search(r"worldwide|anywhere|global", location, re.I)
            and not re.search(r"\b(asia|apac|asia[- ]pacific)\b", places, re.I)):
        return "restricted", f'Location limited to "{location}"'

    m = _first(OPEN_PATTERNS, head)
    if m:
        # Many boards label big-company roles "Anywhere" while the text is clearly for US/Canada employees.
        hint = _first(US_HINTS, body)
        if hint and not re.search(rf"\b({HOME_COUNTRY}|asia|apac|worldwide)\b", body, re.I):
            return "unclear", f'Says "{m.group(0)}", but the post mentions "{hint.group(0)}": {snippet(body, hint.start(), hint.end(), 50)}'
        return "open", f'"{snippet(head, m.start(), m.end())}"'

    # Relocation help without a word about visas: maybe, so ask. Comes before the location rules because the
    # job is usually in another country, and that is exactly what relocation is for.
    if reloc:
        return "unclear", f'Offers relocation but says nothing about a visa, so ask: "{snippet(text, reloc.start(), reloc.end())}"'

    onsite_only = re.search(r"\b(on[- ]?site|onsite|hybrid|in[- ]office)\b", head, re.I) and not re.search(r"\bremote\b", head, re.I)
    if onsite_only and not re.search(GULF, head, re.I):
        return "restricted", f'On-site / hybrid role: "{location or title}"'

    if re.search(GULF, location, flags=re.I):
        return "unclear", f'Gulf role ("{location}"), visa not mentioned: ask before applying'

    # The location names other countries ("Remote - US", "Canada Remote", "Remote - Brazil"): a friendly
    # "work from anywhere" line in the body does not override that.
    if re.search(OTHER_PLACES, location, flags=re.I) and not re.search(r"worldwide|anywhere|global|asia|apac|emea", location, re.I):
        return "restricted", f'Location limited to "{location}"'

    # Only trust 'worldwide/anywhere' in the body when the header itself says remote (or says nothing).
    m = _first(OPEN_PATTERNS, body, ABOUT_COMPANY, ABOUT_COMPANY_AFTER)
    if m and (re.search(r"\bremote\b", head, re.I) or not location.strip()) and not _location_is_elsewhere(location):
        return "open", f'"{snippet(body, m.start(), m.end())}"'

    if _location_is_elsewhere(location):
        return "restricted", f'Location limited to "{location}"'

    return "unclear", "Nothing in the post says where candidates may be based"


MARKET_RULES = [
    ("PK", rf"\b({HOME_COUNTRY}|{PK_CITIES})\b"),
    ("AE", r"\b(dubai|abu dhabi|sharjah|uae|united arab emirates)\b"),
    ("SA", r"\b(riyadh|jeddah|dammam|saudi|ksa)\b"),
    ("QA", r"\b(doha|qatar)\b"),
    ("KW", r"\bkuwait\b"),
    ("UK", r"\b(uk|u\.k\.|united kingdom|london|manchester|england|scotland)\b"),
    ("US", r"\b(us|u\.s\.|usa|united states|new york|nyc|san francisco|sf|california|texas|seattle|boston|austin)\b"),
    ("REMOTE", r"\b(remote|worldwide|anywhere)\b"),
]


def markets(location: str, title: str = "", remote: bool = False) -> str:
    text = f"{title} {location}"
    found = [code for code, rx in MARKET_RULES if re.search(rx, text, flags=re.I)]
    if remote and "REMOTE" not in found:
        found.append("REMOTE")
    return ",".join(found)
