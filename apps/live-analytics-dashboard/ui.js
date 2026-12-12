"use strict";

export const $ = (id) => document.getElementById(id);
export const number = new Intl.NumberFormat();
export const compact = new Intl.NumberFormat("en", {
	notation: "compact",
	maximumFractionDigits: 1,
});
export const day = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
export const time = new Intl.DateTimeFormat(undefined, {
	dateStyle: "medium",
	timeStyle: "short",
});

export function node(tag, className, text) {
	const element = document.createElement(tag);
	if (className) element.className = className;
	if (text !== undefined) element.textContent = text;
	return element;
}

export function svg(tag, attributes = {}) {
	const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
	for (const [name, value] of Object.entries(attributes))
		element.setAttribute(name, value);
	return element;
}

export function link(text, url, className) {
	try {
		const parsed = new URL(url);
		if (parsed.protocol !== "https:" && parsed.protocol !== "http:")
			throw new Error("Unsupported URL");
		const anchor = node("a", className, text);
		anchor.href = parsed.href;
		return anchor;
	} catch {
		return node("span", className, text);
	}
}

export function formatted(formatter, value) {
	const date = new Date(value);
	return Number.isFinite(date.getTime()) ? formatter.format(date) : "";
}

export function age(seconds) {
	const minutes = Math.max(0, Math.floor((Date.now() / 1000 - seconds) / 60));
	if (minutes < 60) return `${minutes}m ago`;
	const hours = Math.floor(minutes / 60);
	return hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`;
}

export function renderList(target, items, render, empty) {
	target.replaceChildren(
		...(items.length ? items.map(render) : [node("p", "empty", empty)]),
	);
}

export function item(title, url, meta, description) {
	const article = node("article", "feed-item");
	const header = node("div", "item-head");
	header.append(link(title, url, "item-title"));
	if (meta) header.append(node("span", "meta", meta));
	article.append(header);
	if (description) article.append(node("p", "item-text", description));
	return article;
}

export function timestamp(target, record, label) {
	const stale =
		record?.stale ||
		(record && Date.now() - Date.parse(record.at) > 26 * 3600000);
	target.dataset.state = stale ? "stale" : "";
	target.textContent = record
		? `${label} · ${stale ? "Cached " : "Updated "}${formatted(time, record.at)}`
		: `${label} · unavailable`;
}

export function selectFilter(container, onChange) {
	container.addEventListener("click", (event) => {
		const button = event.target.closest("button[data-feed]");
		if (!button || button.getAttribute("aria-pressed") === "true") return;
		for (const candidate of container.querySelectorAll("button")) {
			candidate.setAttribute("aria-pressed", String(candidate === button));
		}
		onChange(button.dataset.feed);
	});
}

export const emit = (name, detail) =>
	document.dispatchEvent(new CustomEvent(`devpulse:${name}`, { detail }));
export const on = (name, handler) =>
	document.addEventListener(`devpulse:${name}`, (event) =>
		handler(event.detail),
	);
