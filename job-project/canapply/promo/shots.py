"""Takes high-res screenshots of the local CanApply dashboard for the promo video.
Needs the API and dashboard running (see promo/README.md). Uses Microsoft Edge through Playwright."""
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3020"
TOKEN = sys.argv[2] if len(sys.argv) > 2 else "promo-local"
OUT = Path(__file__).resolve().parent / "shots"
OUT.mkdir(exist_ok=True)

with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge", headless=True)
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=2,
                              reduced_motion="reduce", color_scheme="dark")
    ctx.add_init_script(f"localStorage.setItem('canapply-token', '{TOKEN}')")
    page = ctx.new_page()

    def shot(path: str, name: str, wait_text: str | None = None, full: bool = False):
        page.goto(f"{BASE}{path}", wait_until="networkidle")
        if wait_text:
            page.get_by_text(wait_text).first.wait_for(timeout=20000)
        page.wait_for_timeout(1200)
        page.screenshot(path=str(OUT / f"{name}.png"), full_page=full)
        print("saved", name)

    shot("/dashboard", "dashboard", "Top matches")
    shot("/jobs", "jobs", "Can apply")

    # open the best job to show the "Why" line and the actions
    page.goto(f"{BASE}/jobs", wait_until="networkidle")
    page.wait_for_timeout(1500)
    target = page.get_by_text("Supabase").first
    target.click()
    page.wait_for_timeout(1800)
    page.screenshot(path=str(OUT / "job-open.png"))
    print("saved job-open")

    # restricted jobs: the reason line is the whole point of the product
    page.goto(f"{BASE}/jobs", wait_until="networkidle")
    page.wait_for_timeout(1200)
    try:
        page.get_by_text("Restricted").first.click()
        page.wait_for_timeout(800)
        for label in ("Can apply", "Visa"):
            el = page.get_by_text(label, exact=True).first
            if el.is_visible():
                el.click()
                page.wait_for_timeout(400)
        page.wait_for_timeout(1500)
        page.screenshot(path=str(OUT / "jobs-restricted.png"))
        print("saved jobs-restricted")
        page.get_by_text("Elastic").first.click()
        page.wait_for_timeout(1500)
        page.screenshot(path=str(OUT / "restricted-open.png"))
        print("saved restricted-open")
    except Exception as e:  # noqa: BLE001
        print("restricted view skipped:", e)

    page.goto(f"{BASE}/outreach", wait_until="networkidle")
    page.wait_for_timeout(1200)
    page.get_by_text("GitLab").first.click()
    page.wait_for_timeout(1500)
    page.screenshot(path=str(OUT / "outreach.png"))
    print("saved outreach")
    browser.close()
