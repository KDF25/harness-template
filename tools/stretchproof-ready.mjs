// Preloaded into stretchproof by harness/bin/layout.mjs (node --import). It measures 60 ms after "load", when a React page is
// still a loading screen, and reports that screen as clean. Here a page is handed over only when it is ready:
//   the network is idle → it is the page that was asked for → LAYOUT_READY (a selector) is there → the LAYOUT_OPEN clicks have opened
//   a dialog → no elements come or go for a second → it is still the same page.
// A page that does not get there is an error of the route, not a pass. The tool itself is unchanged.
import { chromium } from 'playwright';

const LIMIT_MS = 60_000;
const QUIET_MS = 1000;
const ready = process.env.LAYOUT_READY;
const clicks = JSON.parse(process.env.LAYOUT_OPEN || '[]');
const DIALOG = '[role=dialog], [role=alertdialog], dialog[open]';

const isQuiet = ([quietMs, limitMs]) =>
	new Promise((resolve) => {
		const began = Date.now();
		let last = began;
		// Elements only: a clock changes text every second.
		const isElement = ({ nodeType }) => nodeType === 1;
		new MutationObserver((list) => {
			if (list.some(({ addedNodes, removedNodes }) => [...addedNodes, ...removedNodes].some(isElement))) last = Date.now();
		}).observe(document, { childList: true, subtree: true });
		const timer = setInterval(() => {
			const quiet = Date.now() - last >= quietMs;
			if (!quiet && Date.now() - began < limitMs) return;
			clearInterval(timer);
			resolve(quiet);
		}, 100);
	});

// A redirect to the login or an error page is not the page; a locale in front (/en/users) is.
function bare(address) {
	const { pathname, hash } = new URL(address);
	return pathname.replace(/^\/[a-z]{2}(-[a-z0-9]+)?(?=\/|$)/i, '').replace(/\/$/, '') + (hash.startsWith('#/') ? hash : '');
}
export const samePage = (asked, opened) => bare(asked) === bare(opened);
function stay(page, asked) {
	if (!samePage(asked, page.url())) throw new Error(`opened ${new URL(page.url()).pathname} instead`);
}

export async function settle(page, asked) {
	await page.waitForLoadState('networkidle', { timeout: LIMIT_MS });
	stay(page, asked);
	// In the DOM, not visible: a heading may be hidden on a phone.
	if (ready) await page.locator(ready).first().waitFor({ state: 'attached', timeout: LIMIT_MS }).catch(() => {
		throw new Error(`the page opened, but it has no "${ready}": the mark of a loaded page is "ready" in harness/layout.json`);
	});
	// One more visible dialog than before the clicks: a cookie banner is a dialog too.
	const dialogs = page.locator(DIALOG).filter({ visible: true });
	const before = clicks.length ? await dialogs.count() : 0;
	for (const selector of clicks) await page.locator(selector).filter({ visible: true }).first().click({ timeout: 15_000 });
	if (clicks.length) await dialogs.nth(before).waitFor({ timeout: 15_000 });
	if (!(await page.evaluate(isQuiet, [QUIET_MS, LIMIT_MS]))) throw new Error('the page keeps changing');
	if (!clicks.length) stay(page, asked);
}

const launch = chromium.launch.bind(chromium);
chromium.launch = async (...args) => {
	const browser = await launch(...args);
	const newContext = browser.newContext.bind(browser);
	browser.newContext = async (...options) => {
		const context = await newContext(...options);
		context.on('page', (page) => {
			const goto = page.goto.bind(page);
			page.goto = async (address, ...rest) => {
				const response = await goto(address, ...rest);
				await settle(page, address);
				return response;
			};
		});
		return context;
	};
	return browser;
};
