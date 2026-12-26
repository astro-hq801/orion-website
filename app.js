// Shared site code: Supabase client, account helpers, nav and footer.
const cfg = window.ORION;
const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey);

const BUNDLES = [
	{ id: "onyx", name: "Onyx", price: "$1.99", blurb: "Crew and cargo capsules, a 9-engine booster, upper stage and solar trunk. 9 parts and a matching suit." },
	{ id: "onyx2", name: "Onyx II", price: "$1.99", blurb: "Reusable booster with folding legs, a 4-seat capsule, cargo, lander and crew trunks. 10 parts and a matching suit.", earn: true },
	{ id: "puscka", name: "Puscka", price: "$0.99", blurb: "A 2-seat cockpit, nose cone, tank, engine, fins and decoupler. 6 parts and a matching suit." },
	{ id: "puscka2", name: "Puscka II", price: "$0.99", blurb: "A winged spaceplane on top of its own tank, engine, fins and decoupler. 6 parts and a matching suit.", earn: true },
	{ id: "phoenix", name: "Phoenix", price: "$1.99", blurb: "Orbital tug: magnet boom, fuel module, RCS drive, solar array, grapple claw and more. 8 parts and a matching suit." },
	{ id: "shuttle", name: "Shuttle", price: "$1.99", blurb: "Orbiter with cockpit, cargo bay and wings, fuselage tank and long solid boosters. 10 parts and a matching suit." },
	{ id: "neuron", name: "Neuron", price: "$2.99", blurb: "A dark blue and orange Moon rocket on a wide flared base: pointed capsule, 2-seat lander, steering fins and folding legs. 11 parts and a matching suit." },
	{ id: "explorer", name: "Explorer", price: "$2.99", blurb: "Deep-space exploration: habitat, science lab, nuclear drive, lander, ascent stage, relay probe. 12 parts and a matching suit." },
];
const ALL_PACK = { id: "full", name: "Orion: Full Edition", price: "$9.99", blurb: "Every bundle and accessory pack, plus 8 exclusive Orionian Prime parts, the Orionian Prime starter rocket and its suit." };

// Same ids, names and prices as Scripts/Sim/Bundles.cs and supabase/functions/create-checkout.
const GEAR = [
	{ id: "gear_party", name: "Party Gear", price: "$0.99", items: [["party_hat", "Party hat", "Jump 40% higher"], ["crown", "Crown", "Gadgets use half the suit power"], ["cat_ears", "Cat ears", "Run 30% faster"], ["shades", "Shades", "Charges suit power in sunlight"], ["cape", "Cape", "Glide down slowly where there is air"], ["balloon", "Balloon", "Makes you almost half as heavy where there is air"]] },
	{ id: "gear_space", name: "Space Gear", price: "$0.99", items: [["antennae", "Alien antennae", "Points to the nearest place to explore"], ["halo", "Halo", "Saves 25% gas for when you run out, once per spacewalk"], ["star_glasses", "Star glasses", "Shows how far the nearest craft is and how fast it moves"], ["wings", "Solar wings", "Fold out in sunlight to refill gas and power"], ["planet", "Tiny planet", "Pulls you gently back to a craft in space"], ["robot", "Constellation", "A robot helper you can drive. It brings gas, tows, scans, scouts and collects shards"]] },
];
const FREE_GEAR = [["headlamp", "Headlamp", "Lights up the dark on spacewalks and in caves"], ["flower", "Flower", "Makes a little jetpack gas in sunlight"], ["glasses", "Glasses", "Shows your height, speed and gravity"], ["flag", "ORION flag", "Shows the way back to the last flag you planted"], ["cat", "Space cat", "Sees in the dark: brighter caves, and it points to crystal shards"], ["hamster", "Hamster", "Charges suit power while you walk or run"], ["crab", "Crab", "Grabs a craft from twice as far"], ["otter", "Otter", "Swims in space: the jetpack uses 30% less gas"]];
const STUDIO = { id: "studio", name: "ORION Studio", price: "$4.99" };

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const emailFor = (username) => `${username.trim().toLowerCase()}@${cfg.emailDomain}`;
const $ = (sel) => document.querySelector(sel);

function showMsg(el, kind, text) {
	el.className = `msg show ${kind}`;
	el.textContent = text;
}

async function currentUser() {
	const { data } = await sb.auth.getSession();
	return data.session?.user ?? null;
}

function usernameOf(user) {
	return user?.user_metadata?.username ?? user?.email?.split("@")[0] ?? "";
}

async function signIn(username, password) {
	const { error } = await sb.auth.signInWithPassword({ email: emailFor(username), password });
	if (error) throw new Error(error.message === "Invalid login credentials" ? "Wrong username or password." : error.message);
}

async function signUp(username, password) {
	if (!/^[A-Za-z0-9_]{3,16}$/.test(username)) throw new Error("Usernames are 3–16 letters, numbers or _.");
	const { data: free, error: rpcErr } = await sb.rpc("username_available", { p_username: username });
	if (rpcErr) throw new Error("Could not check that username. Try again.");
	if (free === false) throw new Error("That username is already taken.");
	const { data, error } = await sb.auth.signUp({ email: emailFor(username), password, options: { data: { username } } });
	if (error) throw new Error(error.message);
	if (!data.session) throw new Error("Account created, but email confirmation is switched on in Supabase.");
}

async function ownership() {
	const user = await currentUser();
	if (!user) return { owned: new Set(), creator: false };
	const [p, c] = await Promise.all([
		sb.from("bundle_purchases").select("bundle_id"),
		sb.from("creators").select("user_id").eq("user_id", user.id),
	]);
	return { owned: new Set((p.data ?? []).map((r) => r.bundle_id)), creator: (c.data?.length ?? 0) > 0 };
}

/** The Full Edition covers every bundle and accessory pack. ORION Studio is sold on its own. */
function owns(id, own) {
	return own.creator || own.owned.has(id) || (id !== "studio" && (own.owned.has("full") || own.owned.has("all")));
}

function buyButton(item, user, own, page) {
	if (owns(item.id, own)) return `<span class="btn" aria-disabled="true">${own.creator ? "Creator" : "Owned"}</span>`;
	if (!cfg.shopOpen) return '<span class="btn" aria-disabled="true">Coming soon</span>';
	return user ? `<button class="btn primary" data-buy="${item.id}">Buy ${item.price}</button>`
		: `<a class="btn primary" href="account.html?next=${page}">Sign in to buy</a>`;
}

function wireBuy(msg) {
	document.querySelectorAll("[data-buy]").forEach((btn) => btn.addEventListener("click", async () => {
		btn.disabled = true; btn.textContent = "Opening checkout…";
		try { await buy(btn.dataset.buy); }
		catch (e) { showMsg(msg, "err", e.message); btn.disabled = false; btn.textContent = "Try again"; }
	}));
}

/** Runs a Supabase function; throws its own error text when it fails. */
async function callFunction(name, body, fallback) {
	const { data, error } = await sb.functions.invoke(name, { body });
	if (!error) return data;
	let text = fallback;
	try { text = (await error.context.json()).error ?? text; } catch { }
	throw new Error(text);
}

/** Studio is stored in parts. Fetch them in order, join them and save one zip. */
async function downloadStudio(progress) {
	const info = await callFunction("studio-download", {}, "The download could not start. Try again.");
	const chunks = [];
	let got = 0;
	for (const url of info.urls) {
		const r = await fetch(url);
		if (!r.ok) throw new Error("The download stopped. Try again.");
		const reader = r.body.getReader();
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			chunks.push(value);
			got += value.length;
			progress(got / info.size);
		}
	}
	if (got !== info.size) throw new Error("The download is incomplete. Try again.");
	const link = document.createElement("a");
	link.href = URL.createObjectURL(new Blob(chunks, { type: "application/zip" }));
	link.download = info.name;
	link.click();
	setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

async function buy(bundleId) {
	if (!cfg.shopOpen) throw new Error("The shop isn't open yet.");
	location.href = (await callFunction("create-checkout", { bundle: bundleId }, "Checkout could not start.")).url;
}

async function renderChrome(active) {
	const user = await currentUser();
	const nav = document.createElement("nav");
	nav.className = "top";
	const link = (href, id, text) => `<a href="${href}" class="${active === id ? "on" : ""}">${text}</a>`;
	nav.innerHTML = `<div class="wrap">
		<a class="brand" href="index.html"><img src="assets/icon_orion.png" alt=""><span>ORION</span></a>
		<div class="links">
			${link("index.html", "home", "Game")}
			${link("download.html", "download", "Download")}
			${link("server.html", "server", "Server")}
			${link("shop.html", "shop", "Shop")}
			${link("accessories.html", "accessories", "Accessories")}
			${link("mods.html", "mods", "Mods")}
			${link("account.html", "account", user ? esc(usernameOf(user)) : "Sign in")}
		</div></div>`;
	document.body.prepend(nav);
	const foot = document.createElement("footer");
	foot.innerHTML = `<div class="wrap"><span>© ${new Date().getFullYear()} ORION</span>
		<span><a href="download.html">Download</a> · <a href="mods.html">Mods</a> · <a href="privacy.html">Privacy and chat rules</a></span></div>`;
	document.body.append(foot);
	return user;
}
