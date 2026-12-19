"""Run against a disposable server on localhost with Playwright and Chromium."""
from playwright.sync_api import sync_playwright, expect
from secrets import token_hex

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    def register():
        page = browser.new_page()
        page.set_default_timeout(7500)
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

    axis.click('text=Add formation')
    axis.fill('#unit','Recon')
    axis.get_by_label('Fuel (L)').fill('250')
    axis.click('text=Save formation')
    gm.click('text=Edit')
    axis.click('text=Edit')
    axis.get_by_label('Fuel (L)').fill('200')
    axis.click('text=Save formation')
    expect(axis.locator('tbody')).to_contain_text('200')
    gm.click('text=Save formation')
    expect(gm.locator('#problem')).to_contain_text('Record changed')
    snapshot = allies.evaluate("api('state')")
    assert snapshot['units']==[] and not snapshot['invites']
    assert allies.evaluate("api('save',{side:'Axis',stock:Array(7).fill(0),name:'Bad'}).catch(e=>e.message)")=='Access denied'
    gm.click('#close')
    expect(gm.locator('tbody').first).to_contain_text('200')
    browser.close()
    print('Browser checks passed')
