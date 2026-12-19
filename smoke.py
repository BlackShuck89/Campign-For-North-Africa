"""Run against a disposable server on localhost with Playwright and Chromium."""
from os import getenv
from secrets import token_hex
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel=getenv('BROWSER_CHANNEL'))
    errors = []
    expect.set_options(timeout=12000)

    def register():
        page = browser.new_page()
        page.on('pageerror', lambda exc: errors.append(str(exc)))
        page.set_default_timeout(12000)
        page.goto('http://127.0.0.1:8787')
        page.fill('#auth [name=name]', token_hex(6))
        page.fill('#auth [name=password]', token_hex(10))
        page.click('text=Create account')
        return page

    gm = register()
    gm.fill('#create input','Field test')
    gm.click('text=Create campaign')
    gm.click('summary')
    axis, allies = register(), register()
    for player, side in [(axis,'axis'),(allies,'allies')]:
        player.fill('#join input',gm.input_value('#'+side))
        player.click('text=Join campaign')
        expect(player.locator('#ledger section')).to_have_count(1)
        expect(player.locator('#review')).to_be_hidden()

    axis.click('text=Add formation')
    axis.fill('#unit','Recon')
    axis.get_by_label('Personnel',exact=True).fill('10')
    axis.get_by_label('Fuel (L)',exact=True).fill('250')
    axis.click('text=Save formation')
    gm.click('[data-op=edit]')
    axis.click('[data-op=edit]')
    axis.get_by_label('Fuel (L)',exact=True).fill('200')
    axis.click('text=Save formation')
    expect(axis.locator('tbody')).to_contain_text('200')
    gm.click('text=Save formation')
    expect(gm.locator('#problem')).to_contain_text('Record changed')
    gm.click('#close')
    expect(gm.locator('tbody').first).to_contain_text('200')

    axis.click('[data-op=plan]')
    axis.fill('[name=water]','2.5')
    expect(axis.locator('#projection')).to_contain_text('short by 25')
    axis.click('#apply')
    expect(axis.locator('#ledger')).to_contain_text('short by 25')
    expect(gm.locator('#ledger')).to_contain_text('short by 25')
    gm.click('#review')
    expect(gm.locator('#apply')).to_be_hidden()
    gm.click('#dismiss')

    axis.click('text=Add formation')
    axis.fill('#unit','Depot')
    axis.get_by_label('Water (L)',exact=True).fill('100')
    axis.click('text=Save formation')
    axis.locator('tr').filter(has_text='Depot').get_by_text('Send').click()
    axis.fill('[name=amount1]','35')
    axis.click('#apply')
    expect(axis.locator('#summary')).to_contain_text('covered')
    expect(gm.locator('#summary')).to_contain_text('covered')
    expect(gm.locator('#ledger')).to_contain_text('Depot')
    gm.click('#review')
    gm.click('#apply')
    for page in [gm,axis,allies]:
        expect(page.locator('#stage')).to_have_text('Supply stage 2')
    expect(allies.locator('#ledger')).not_to_contain_text('Recon')
    expect(axis.locator('tr').filter(has_text='Recon').locator('td').nth(3)).to_contain_text('10')
    axis.click('[data-op=history]')
    expect(axis.locator('#events')).to_contain_text('Depot → Recon')
    assert not errors, errors
    browser.close()
    print('Browser checks passed')
