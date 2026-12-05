/*
 * BrickTracker – iPhone-App (PWA): Oberfläche und Bedienung.
 * Daten, Dateiformat und Berechnungen stecken in data.js.
 */
(function () {
    'use strict';

    const BT = window.BT;
    const APP_VERSION = '1.0';
    const STORAGE_KEY = 'bricktracker-data';
    const META_KEY = 'bricktracker-meta';
    const PREV_KEY = 'bricktracker-data-vor-import';
    const BACKUP_NAME = 'bricktracker-data.txt';

    const COLORS = { green: '#15803D', amber: '#F59E0B', primary: '#D9232D', blue: '#1D4ED8' };
    const THEME_PRESETS = ['Star Wars', 'Technic', 'Icons', 'City', 'Ninjago', 'Harry Potter', 'Marvel', 'Creator',
        'Friends', 'Architecture', 'Speed Champions', 'Ideas', 'Sonstige'];
    const SHIPPING_PRESETS = ['DHL Päckchen', 'DHL Paket bis 2 kg', 'DHL Paket bis 5 kg', 'DHL Paket bis 10 kg',
        'Hermes Paket', 'Deutsche Post Warenpost', 'Abholung / Selbstabholer'];
    const MATERIAL_PRESETS = ['Versandkarton', 'Luftpolsterfolie', 'Füllmaterial / Papier', 'Klebeband',
        'Polstertasche', 'Versandetikett'];

    const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isStandalone = window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;

    const $ = (sel, root) => (root || document).querySelector(sel);
    const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

    const ICON = {
        chev: '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5.5l6.5 6.5L9 18.5"/></svg>',
        lot: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5l8.5 4.5L12 12.5 3.5 8z"/><path d="M3.5 12.2L12 16.7l8.5-4.5"/><path d="M3.5 16.2L12 20.7l8.5-4.5"/></svg>',
        calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
        clear: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 100 20 10 10 0 000-20zm3.54 12.12l-1.42 1.42L12 13.41l-2.12 2.13-1.42-1.42L10.59 12 8.46 9.88l1.42-1.42L12 10.59l2.12-2.13 1.42 1.42L13.41 12z"/></svg>',
        trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12.5A1.5 1.5 0 008.5 21h7a1.5 1.5 0 001.5-1.5L18 7M9 7V4.5h6V7"/></svg>',
    };

    // ---------- Formatierung (wie Ui.java / Form.java) ----------
    const nf = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const money = v => nf.format(Math.abs(v) < 0.005 ? 0 : v) + ' €';
    const signed = v => (v > 0.004 ? '+' : '') + money(v);
    const tone = v => v < -0.004 ? 'neg' : v > 0.004 ? 'pos' : '';
    const pct = v => v.toFixed(1).replace('.', ',');
    const numStr = v => v ? v.toFixed(2).replace('.', ',') : '';
    const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);
    const setTitle = s => (s.setNumber + ' ' + s.name).trim();

    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    /** "12,50", "12.50", "1.234,50" -> Zahl; leer -> 0; sonst Fehler. */
    function parseNum(str) {
        let s = String(str || '').replace(/[\s €]/g, '');
        if (!s) return 0;
        if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
        if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(s)) throw new Error('Ungültige Zahl');
        return Number(s);
    }

    const fmtDate = d => d ? d.slice(8, 10) + '.' + d.slice(5, 7) + '.' + d.slice(0, 4) : '';
    function fmtDateLong(d) {
        const dt = new Date(d + 'T12:00:00');
        return isNaN(dt) ? d : dt.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
    }
    function todayISO() {
        const d = new Date();
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
    function fmtDateTime(ts) {
        const d = new Date(ts);
        return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) + ', '
            + d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + ' Uhr';
    }

    // ---------- Speichern auf dem Gerät ----------
    let db;
    let meta = {};

    function loadMeta() {
        try { meta = JSON.parse(localStorage.getItem(META_KEY)) || {}; } catch (e) { meta = {}; }
    }
    function saveMeta() {
        try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch (e) { /* ignorieren */ }
    }
    function load() {
        let raw = '';
        try { raw = localStorage.getItem(STORAGE_KEY) || ''; } catch (e) { /* privater Modus */ }
        db = BT.createStore(BT.parse(raw));
        loadMeta();
    }
    function persist() {
        try {
            localStorage.setItem(STORAGE_KEY, BT.serialize(db));
        } catch (e) {
            alertBox('Speichern fehlgeschlagen', 'Die Daten konnten nicht auf dem Gerät gespeichert werden. Bitte über „Daten & Backup“ ein Backup exportieren.');
            return false;
        }
        meta.modified = Date.now();
        saveMeta();
        requestPersistence();
        return true;
    }
    let persistRequested = false;
    function requestPersistence() {
        if (persistRequested) return;
        persistRequested = true;
        try {
            if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
        } catch (e) { /* nicht unterstützt */ }
    }
    function saveAndRefresh() {
        persist();
        refreshAll();
    }
    function needsBackup() {
        if (!db.sets.length && !db.lots.length) return false;
        if (!meta.lastBackup) return true;
        return meta.modified > meta.lastBackup && Date.now() - meta.lastBackup > 7 * 864e5;
    }

    // ---------- Bausteine ----------
    function chipClass(t) {
        if (/^(Neu|Verkauft|Abgeschlossen|Im Plus)/.test(t)) return 'chip-green';
        if (t.startsWith('Gebraucht')) return 'chip-amber';
        if (t.startsWith('Bei eBay')) return 'chip-blue';
        if (t.startsWith('Noch im Minus')) return 'chip-red';
        return 'chip-gray';
    }
    const chip = t => `<span class="chip ${chipClass(t)}">${esc(t)}</span>`;

    const kpi = (title, color, value, cls, sub, wide) =>
        `<div class="card kpi${wide ? ' wide' : ''}"><div class="kpi-title"><i class="dot" style="background:${color}"></i>${esc(title)}</div>` +
        `<div class="kpi-value ${cls || ''}">${esc(value)}</div><div class="kpi-sub">${esc(sub)}</div></div>`;

    const titleCell = s => `<div class="row-title"><b>${esc(s.setNumber) || '–'}</b><span>${esc(s.name) || '–'}</span></div>`;
    const amountCell = (value, label, cls) => `<div class="row-amount"><b class="${cls || ''}">${esc(value)}</b><span>${esc(label)}</span></div>`;
    const fact = (label, value) => `<div><span>${esc(label)}</span><b>${esc(value)}</b></div>`;
    const metaText = (text, icon) => `<span class="meta-text">${icon || ''}<span>${esc(text)}</span></span>`;
    const emptyState = (title, text, buttons) =>
        `<li class="empty"><b>${esc(title)}</b>${esc(text)}${buttons ? '<div>' + buttons + '</div>' : ''}</li>`;

    const matches = (s, q) => !q || (s.setNumber + ' ' + s.name + ' ' + s.theme).toLowerCase().includes(q);
    const searchValue = id => $('#' + id).value.trim().toLowerCase();

    /** Große Beträge in den Kennzahl-Karten verkleinern statt abschneiden. */
    function fitValues(root) {
        $$('.kpi-value', root).forEach(el => {
            el.style.fontSize = '';
            if (!el.clientWidth) return;
            let size = parseFloat(getComputedStyle(el).fontSize);
            while (el.scrollWidth > el.clientWidth && size > 14) {
                size -= 1;
                el.style.fontSize = size + 'px';
            }
        });
    }

    // ---------- Seite: Dashboard ----------
    function refreshDashboard() {
        const income = db.totalIncome(), expenses = db.totalExpenses(), profit = db.realizedProfit();
        const soldCount = db.soldSets().length, active = db.activeSets();
        const marge = income <= 0 ? 'Noch keine Verkäufe' : 'Marge ' + pct(profit / income * 100) + ' % · nur verkaufte Sets';
        $('#dash-kpis').innerHTML =
            kpi('Einnahmen', COLORS.green, money(income), '', 'aus ' + plural(soldCount, 'verkauftem Set', 'verkauften Sets')) +
            kpi('Ausgaben', COLORS.amber, money(expenses), '', 'Einkauf, Gebühren, Versand') +
            kpi('Gewinn / Verlust', COLORS.primary, signed(profit), tone(profit), marge) +
            kpi('Lagerwert', COLORS.blue, money(db.stockValue()), '', plural(active.length, 'aktives Set', 'aktive Sets') + ' (Einkaufswert)');

        const q = searchValue('dash-search');
        const rows = active.filter(s => matches(s, q));
        $('#dash-count').textContent = plural(rows.length, 'Set', 'Sets');
        let html;
        if (rows.length) html = rows.map(dashRow).join('');
        else if (!db.sets.length && !db.lots.length) {
            html = emptyState('Noch keine Sets', 'Lege dein erstes Set an oder importiere deine Daten vom PC (bricktracker-data.txt).',
                '<button class="btn btn-primary" data-action="new-set"><span class="plus">+</span> Neues Set</button>' +
                '<button class="btn" data-action="import">Daten importieren</button>');
        } else if (q) html = emptyState('Keine Treffer', 'Kein aktives Set passt zu „' + q + '“.');
        else html = emptyState('Keine aktiven Sets', 'Alle Sets sind verkauft. Neue Sets legst du über „+ Neues Set“ an.');
        $('#dash-list').innerHTML = html;
    }

    function dashRow(s) {
        const lot = db.findLot(s.lotId);
        const status = !s.ebayItemNo && !s.listedDate ? 'Im Lager' : 'Bei eBay';
        return `<li class="row" data-action="set-menu" data-id="${esc(s.id)}"><div class="row-body">` +
            `<div class="row-top">${titleCell(s)}${amountCell(money(db.purchaseCost(s)), 'Einkauf')}</div>` +
            `<div class="row-meta">${chip(BT.COND[s.condition].short)}${chip(status)}` +
            (s.theme ? metaText(s.theme) : '') + (lot ? metaText(lot.name, ICON.lot) : '') +
            `</div></div>${ICON.chev}</li>`;
    }

    // ---------- Seite: Verkauft ----------
    function refreshSold() {
        const sold = db.soldSets();
        let income = 0, costs = 0, profit = 0;
        sold.forEach(s => {
            income += s.salePrice;
            costs += db.sellingCosts(s) + db.purchaseCost(s);
            profit += db.profit(s);
        });
        $('#sold-kpis').innerHTML =
            kpi('Einnahmen', COLORS.green, money(income), '', plural(sold.length, 'verkauftes Set', 'verkaufte Sets')) +
            kpi('Kosten gesamt', COLORS.amber, money(costs), '', 'Einkauf, Gebühren, Versand, Material') +
            kpi('Gewinn / Verlust', COLORS.primary, signed(profit), tone(profit), 'nur verkaufte Sets', true);

        const q = searchValue('sold-search');
        const key = s => s.soldDate || '';
        const rows = sold.filter(s => matches(s, q)).sort((a, b) => key(a) === key(b) ? 0 : key(a) < key(b) ? 1 : -1);
        $('#sold-count').textContent = plural(rows.length, 'Set', 'Sets');
        $('#sold-list').innerHTML = rows.length ? rows.map(soldRow).join('')
            : q ? emptyState('Keine Treffer', 'Kein verkauftes Set passt zu „' + q + '“.')
                : emptyState('Noch keine Verkäufe', 'Tippe im Dashboard auf ein Set und wähle „Als verkauft markieren“.');
    }

    function soldRow(s) {
        const p = db.profit(s);
        return `<li class="row" data-action="sold-menu" data-id="${esc(s.id)}"><div class="row-body">` +
            `<div class="row-top">${titleCell(s)}${amountCell(signed(p), 'Gewinn/Verlust', tone(p) || 'zero-muted')}</div>` +
            '<div class="facts">' +
            fact('Verkauft am', fmtDate(s.soldDate) || '–') +
            fact('Verkaufspreis', money(s.salePrice)) +
            fact('eBay-Gebühr', money(-s.ebayFees)) +
            fact('Versand', money(-db.shipping(s))) +
            fact('Material', money(-db.material(s))) +
            fact('Einkauf', money(-db.purchaseCost(s))) +
            `</div></div>${ICON.chev}</li>`;
    }

    // ---------- Seite: Versand & Material ----------
    let shipSheet = null;

    function refreshShipping() {
        const q = searchValue('ship-search');
        const list = db.sets.filter(s => matches(s, q));
        const rows = list.filter(s => s.sold).concat(list.filter(s => !s.sold));
        $('#ship-count').textContent = plural(rows.length, 'Set', 'Sets');
        $('#ship-list').innerHTML = rows.length ? rows.map(shipRow).join('')
            : q ? emptyState('Keine Treffer', 'Kein Set passt zu „' + q + '“.')
                : emptyState('Noch keine Sets', 'Sobald du Sets angelegt hast, kannst du ihnen hier Versand- und Materialkosten zuordnen.');
        if (shipSheet) shipSheet.render();
    }

    function shipRow(s) {
        const sh = db.shipping(s), ma = db.material(s);
        return `<li class="row" data-action="ship-open" data-id="${esc(s.id)}"><div class="row-body">` +
            `<div class="row-top">${titleCell(s)}${amountCell(money(sh + ma), 'Summe')}</div>` +
            `<div class="row-meta">${chip(s.sold ? 'Verkauft' : 'Im Lager')}${metaText('Versand ' + money(sh) + ' · Material ' + money(ma))}</div>` +
            `</div>${ICON.chev}</li>`;
    }

    // ---------- Seite: Konvolute ----------
    function lotStatus(st) {
        if (st.total > 0 && st.sold === st.total) return 'Abgeschlossen';
        return st.profit >= 0 ? 'Im Plus (' + (st.total - st.sold) + ' offen)' : 'Noch im Minus';
    }

    function refreshLots() {
        const n = db.lots.length;
        $('#lots-count').textContent = plural(n, 'Konvolut', 'Konvolute');
        $('#lots-list').innerHTML = n ? db.lots.map(lotRow).join('')
            : emptyState('Noch keine Konvolute', 'Ein Konvolut sind mehrere Sets, die du zusammen zu einem Gesamtpreis gekauft hast.',
                '<button class="btn btn-primary" data-action="new-lot"><span class="plus">+</span> Neues Konvolut</button>');
    }

    function lotRow(l) {
        const st = db.lotStats(l);
        const sub = [l.source, fmtDate(l.date)].filter(Boolean).join(' · ') || '–';
        return `<li class="row" data-action="lot-menu" data-id="${esc(l.id)}"><div class="row-body">` +
            `<div class="row-top"><div class="row-title"><b>${esc(l.name) || '–'}</b><span>${esc(sub)}</span></div>` +
            `${amountCell(signed(st.profit), 'Gewinn/Verlust', tone(st.profit) || 'zero-muted')}</div>` +
            `<div class="row-meta">${chip(lotStatus(st))}${metaText(st.sold + ' / ' + st.total + ' verkauft')}</div>` +
            '<div class="facts">' + fact('Einkauf', money(l.price)) + fact('Einnahmen', money(st.revenue)) + fact('Kosten', money(-st.costs)) + '</div>' +
            `</div>${ICON.chev}</li>`;
    }

    // ---------- Alles aktualisieren ----------
    function refreshAll() {
        refreshDashboard();
        refreshSold();
        refreshShipping();
        refreshLots();
        $('#backup-badge').hidden = !needsBackup();
        if (dataSheet) dataSheet.render();
        fitValues($('#page-' + currentTab));
    }

    function renderInstallHint() {
        const show = isIOS && !isStandalone && !meta.hideInstall;
        $('#install-hint').innerHTML = show
            ? '<div class="install"><div><b>Als App installieren:</b> In Safari auf <b>Teilen</b> tippen (bei iOS 26 zuerst auf <b>•••</b>) und ' +
            '<b>„Zum Home-Bildschirm“</b> wählen. Danach BrickTracker nur noch über das App-Symbol öffnen – dort liegen deine Daten.</div>' +
            '<button data-action="hide-install" aria-label="Hinweis schließen">×</button></div>'
            : '';
    }

    // ---------- Navigation ----------
    let currentTab = 'dashboard';

    function showTab(name) {
        const page = $('#page-' + name);
        if (!page) return;
        if (name === currentTab) {
            page.scrollTo({ top: 0, behavior: 'smooth' });
            return;
        }
        currentTab = name;
        $$('.page').forEach(p => { p.hidden = p !== page; });
        $$('.tab').forEach(t => t.setAttribute('aria-selected', String(t.dataset.tab === name)));
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
        fitValues(page);
    }

    // ---------- Ebenen: Sheets, Dialoge, Aktionsmenüs ----------
    function openLayer(html, cls, onBackdrop) {
        const el = document.createElement('div');
        el.className = 'layer' + (cls ? ' ' + cls : '');
        el.innerHTML = '<div class="backdrop"></div>' + html;
        $('#layers').appendChild(el);
        el.getBoundingClientRect(); // Startzustand für die Animation festhalten
        el.classList.add('open');
        if (onBackdrop) $('.backdrop', el).addEventListener('click', onBackdrop);
        let closed = false;
        return {
            el,
            close() {
                if (closed) return;
                closed = true;
                if (el.contains(document.activeElement)) document.activeElement.blur();
                el.classList.remove('open');
                setTimeout(() => el.remove(), 380);
            },
        };
    }

    function dialog(title, message, buttons) {
        return new Promise(resolve => {
            const html = `<div class="alert" role="alertdialog" aria-modal="true"><div class="alert-body"><h3>${esc(title)}</h3>` +
                (message ? `<p>${esc(message)}</p>` : '') + '</div><div class="alert-btns">' +
                buttons.map((b, i) => `<button type="button" data-i="${i}" class="${b.style || ''}">${esc(b.label)}</button>`).join('') +
                '</div></div>';
            const L = openLayer(html, 'center');
            $('.alert-btns', L.el).addEventListener('click', e => {
                const b = e.target.closest('button');
                if (!b) return;
                L.close();
                resolve(buttons[+b.dataset.i].value);
            });
        });
    }
    const alertBox = (title, message) => dialog(title, message, [{ label: 'OK', value: true }]);
    const confirmBox = (title, message, okLabel, destructive) => dialog(title, message, [
        { label: 'Abbrechen', value: false, style: 'cancel' },
        { label: okLabel, value: true, style: destructive ? 'destructive' : '' },
    ]);

    function actionSheet(title, subtitle, items) {
        const html = '<div class="action-sheet"><div class="as-group">' +
            (title ? `<div class="as-title"><b>${esc(title)}</b>${esc(subtitle || '')}</div>` : '') +
            items.map((it, i) => `<button type="button" class="as-btn ${it.style || ''}" data-i="${i}">${esc(it.label)}</button>`).join('') +
            '</div><div class="as-group"><button type="button" class="as-btn cancel" data-i="-1">Abbrechen</button></div></div>';
        const L = openLayer(html, '', () => L.close());
        $('.action-sheet', L.el).addEventListener('click', e => {
            const b = e.target.closest('button');
            if (!b) return;
            L.close();
            const i = +b.dataset.i;
            if (i >= 0) setTimeout(() => items[i].run(), 60);
        });
    }

    /**
     * Sheet von unten (wie bei iOS). Optionen:
     * title, body, onSave(root) -> false hält offen, onMount(root), actions {name: fn(btn, root)},
     * cancelLabel (null = ohne), saveLabel, saveStyle ('pill' | 'text'), tall, backdropClose, onClose
     */
    function sheet(o) {
        const left = o.cancelLabel === undefined ? 'Abbrechen' : o.cancelLabel;
        const html = `<div class="sheet${o.tall === false ? '' : ' tall'}" role="dialog" aria-modal="true" aria-label="${esc(o.title)}">` +
            '<div class="sheet-top"><div class="grabber"></div><div class="sheet-head">' +
            (left ? `<button type="button" class="head-btn" data-act="cancel">${esc(left)}</button>` : '<span></span>') +
            `<h2>${esc(o.title)}</h2>` +
            `<button type="button" class="head-btn ${o.saveStyle === 'text' ? 'right' : 'pill'}" data-act="save">${esc(o.saveLabel || 'Speichern')}</button>` +
            `</div></div><div class="sheet-body">${o.body}</div></div>`;
        const L = openLayer(html, '', o.backdropClose ? () => close() : null);
        const root = L.el;
        function close() {
            L.close();
            if (o.onClose) o.onClose();
        }
        root.addEventListener('click', e => {
            const t = e.target.closest('[data-act]');
            if (!t) return;
            const act = t.dataset.act;
            if (act === 'cancel') close();
            else if (act === 'save') {
                if (!o.onSave || o.onSave(root) !== false) close();
            } else if (o.actions && o.actions[act]) {
                e.preventDefault();
                o.actions[act](t, root);
            }
        });
        wireDates(root);
        wireEnter(root);
        if (o.onMount) o.onMount(root);
        return { el: root, close };
    }

    // ---------- Formularfelder ----------
    const F = {
        text(id, label, value, attrs, extra) {
            return `<label class="field"><span class="field-label">${esc(label)}</span>` +
                `<input class="input" type="text" id="f-${id}" value="${esc(value)}" ${attrs || ''}>${extra || ''}</label>`;
        },
        money(id, label, value, attrs, extra) {
            return F.text(id, label, numStr(value), 'inputmode="decimal" placeholder="0,00" autocomplete="off" ' + (attrs || ''), extra);
        },
        select(id, label, options, value) {
            return `<label class="field"><span class="field-label">${esc(label)}</span><select class="input" id="f-${id}">` +
                options.map(([v, t]) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(t)}</option>`).join('') +
                '</select></label>';
        },
        date(id, label, value, clearable) {
            return `<div class="field"><span class="field-label">${esc(label)}</span><div class="date-input">${ICON.calendar}` +
                `<span class="date-text"></span><input type="date" id="f-${id}" value="${esc(value)}" aria-label="${esc(label)}">` +
                (clearable === false ? '' : `<button type="button" class="date-clear" aria-label="Datum entfernen">${ICON.clear}</button>`) +
                '</div></div>';
        },
        toggle(id, label, checked) {
            return `<label class="toggle-row"><span>${esc(label)}</span>` +
                `<input type="checkbox" class="switch-input" id="f-${id}"${checked ? ' checked' : ''}><span class="switch"></span></label>`;
        },
        area(id, value) {
            return `<label class="field"><textarea class="input" id="f-${id}" rows="4" aria-label="Notizen">${esc(value)}</textarea></label>`;
        },
    };
    const group = (title, inner) =>
        `<div class="group">${title ? `<div class="group-title">${esc(title)}</div>` : ''}<div class="group-box">${inner}</div></div>`;

    function reader(root) {
        const el = id => $('#f-' + id, root);
        return { v: id => el(id).value, t: id => el(id).value.trim(), c: id => el(id).checked };
    }

    function wireDates(root) {
        $$('.date-input', root).forEach(w => {
            const inp = $('input', w), txt = $('.date-text', w), clr = $('.date-clear', w);
            const upd = () => {
                const v = inp.value;
                w.classList.toggle('has-value', !!v);
                txt.textContent = v ? fmtDateLong(v) : 'Kein Datum';
                txt.classList.toggle('placeholder', !v);
            };
            inp.addEventListener('input', upd);
            inp.addEventListener('change', upd);
            inp.addEventListener('blur', upd);
            if (!isIOS) inp.addEventListener('click', () => { try { inp.showPicker(); } catch (e) { /* egal */ } });
            if (clr) clr.addEventListener('click', e => {
                e.preventDefault();
                e.stopPropagation();
                inp.value = '';
                upd();
            });
            upd();
        });
    }

    /** "Weiter"-Taste der iPhone-Tastatur springt zum nächsten Feld. */
    function wireEnter(root) {
        root.addEventListener('keydown', e => {
            const t = e.target;
            if (e.key !== 'Enter' || t.tagName !== 'INPUT' || t.type === 'checkbox' || t.type === 'date') return;
            e.preventDefault();
            if (t.dataset.enter && root._enterActions && root._enterActions[t.dataset.enter]) {
                root._enterActions[t.dataset.enter]();
                return;
            }
            const fields = $$('input.input:not([disabled])', root).filter(el => el.offsetParent !== null);
            const next = fields[fields.indexOf(t) + 1];
            if (next) next.focus(); else t.blur();
        });
    }

    // ---------- Set anlegen / bearbeiten (SetDialog) ----------
    function openSetSheet(s) {
        if (!s) return;
        const isNew = !db.sets.includes(s);
        const themes = Array.from(new Set(THEME_PRESETS.concat(db.sets.map(x => x.theme).filter(Boolean))));
        const cur = db.findLot(s.lotId);
        const noAuto = 'autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="next"';

        const body =
            group('Set',
                F.text('number', 'Setnummer *', s.setNumber, noAuto + ' autocapitalize="off" placeholder="z. B. 75192"') +
                F.text('name', 'Setname', s.name, 'autocomplete="off" enterkeyhint="next"') +
                F.text('theme', 'Thema/Serie', s.theme, noAuto + ' list="theme-list"') +
                F.select('cond', 'Zustand', BT.CONDITIONS.map(c => [c.id, c.label]), s.condition) +
                F.select('lot', 'Konvolut', [['', '(kein Konvolut – Einzelkauf)']].concat(db.lots.map(l => [l.id, l.name])), cur ? cur.id : '') +
                F.money('purchase', 'Einkaufspreis (€)', s.purchasePrice, 'enterkeyhint="next"',
                    '<span class="hint" id="purchase-hint" hidden>Wird anteilig aus dem Konvolut-Preis berechnet.</span>')) +
            `<datalist id="theme-list">${themes.map(t => `<option value="${esc(t)}"></option>`).join('')}</datalist>` +
            '<div data-sec="new">' + group('Neu – Zustand der Box',
                F.text('box', 'Box (Dellen, Kratzer, …)', s.boxCondition, 'enterkeyhint="next"') +
                F.toggle('seal', 'Siegel intakt', s.sealIntact)) + '</div>' +
            '<div data-sec="used">' + group('Gebraucht – Details',
                F.toggle('complete', 'Set ist komplett', s.complete) +
                F.toggle('checked', 'Gegen Inventarliste geprüft', s.checkedInventory) +
                F.text('missing', 'Fehlende Teile', s.missingParts, 'enterkeyhint="next"') +
                F.toggle('cleaned', 'Gereinigt', s.cleaned) +
                F.toggle('smoker', 'Aus Raucherhaushalt', s.smoker) +
                F.toggle('pets', 'Aus Haustierhaushalt', s.pets) +
                F.toggle('yellowing', 'Vergilbung bei weißen Steinen', s.yellowing) +
                F.toggle('stickers', 'Aufkleber aufgeklebt', s.stickersApplied) +
                F.text('wear', 'Abnutzung/Bissspuren', s.wear, 'enterkeyhint="next"')) + '</div>' +
            group('Dabei',
                F.toggle('withBox', 'Originalverpackung', s.withBox) +
                F.toggle('withManual', 'Bauanleitung', s.withManual) +
                F.toggle('withSheet', 'Aufkleberbogen', s.withStickerSheet) +
                F.text('extras', 'Zusatzteile', s.extras, 'enterkeyhint="next"')) +
            group('eBay',
                F.text('ebayNo', 'Artikelnummer', s.ebayItemNo, 'inputmode="numeric" autocomplete="off" enterkeyhint="done"') +
                F.date('listed', 'Eingestellt am', s.listedDate)) +
            group('Notizen', F.area('notes', s.notes)) +
            '<button type="button" class="btn btn-block" data-act="copy-title">eBay-Titel kopieren</button>';

        sheet({
            title: isNew ? 'Neues Set anlegen' : 'Set bearbeiten',
            body,
            onMount(root) {
                const cond = $('#f-cond', root), lot = $('#f-lot', root), purchase = $('#f-purchase', root);
                const updCond = () => {
                    const neu = BT.COND[cond.value].isNew;
                    $('[data-sec="new"]', root).hidden = !neu;
                    $('[data-sec="used"]', root).hidden = neu;
                };
                const updLot = () => {
                    purchase.disabled = !!lot.value;
                    $('#purchase-hint', root).hidden = !lot.value;
                };
                cond.addEventListener('change', updCond);
                lot.addEventListener('change', updLot);
                updCond();
                updLot();
            },
            actions: { 'copy-title': (btn, root) => copyTitle(root) },
            onSave(root) {
                const r = reader(root);
                if (!r.t('number')) {
                    alertBox('Setnummer fehlt', 'Bitte eine Setnummer eingeben.');
                    return false;
                }
                const lotId = r.v('lot');
                let pp = 0;
                if (!lotId) {
                    try { pp = parseNum(r.v('purchase')); } catch (e) {
                        alertBox('Ungültige Eingabe', 'Bitte den Einkaufspreis als Zahl eingeben, z. B. 12,50');
                        return false;
                    }
                }
                Object.assign(s, {
                    setNumber: r.t('number'), name: r.t('name'), theme: r.t('theme'), condition: r.v('cond'),
                    lotId, purchasePrice: lotId ? 0 : pp,
                    boxCondition: r.t('box'), sealIntact: r.c('seal'),
                    complete: r.c('complete'), checkedInventory: r.c('checked'), missingParts: r.t('missing'),
                    cleaned: r.c('cleaned'), smoker: r.c('smoker'), pets: r.c('pets'), yellowing: r.c('yellowing'),
                    stickersApplied: r.c('stickers'), wear: r.t('wear'),
                    withBox: r.c('withBox'), withManual: r.c('withManual'), withStickerSheet: r.c('withSheet'), extras: r.t('extras'),
                    ebayItemNo: r.t('ebayNo'), listedDate: r.v('listed'),
                    notes: r.t('notes'),
                });
                if (isNew) db.sets.push(s);
                saveAndRefresh();
                toast(isNew ? 'Set angelegt' : 'Änderungen gespeichert');
            },
        });
    }

    function copyTitle(root) {
        const r = reader(root);
        const t = ('LEGO ' + r.t('number') + ' ' + r.t('name') + ' ' + r.t('theme') + ' – ' + BT.COND[r.v('cond')].label)
            .replace(/\s+/g, ' ').trim();
        copyText(t).then(ok => ok ? toast('Kopiert: ' + t) : alertBox('eBay-Titel', t));
    }

    function copyText(t) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            return navigator.clipboard.writeText(t).then(() => true, () => legacyCopy(t));
        }
        return Promise.resolve(legacyCopy(t));
    }

    function legacyCopy(t) {
        const ta = document.createElement('textarea');
        ta.value = t;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, t.length);
        let ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        ta.remove();
        return ok;
    }

    // ---------- Verkauf eintragen (SaleDialog) ----------
    function openSaleSheet(s) {
        if (!s) return;
        const body =
            `<p class="sheet-sub">${esc(setTitle(s))}</p>` +
            group(null,
                F.money('price', 'Verkaufspreis (€)', s.salePrice, 'enterkeyhint="next"') +
                F.money('fees', 'eBay-Gebühren (€)', s.ebayFees, 'enterkeyhint="done"',
                    '<span class="hint">Alles, was eBay abgezogen hat: Verkaufsprovision, Zahlungs- und ggf. Werbegebühren.</span>') +
                F.date('date', 'Verkauft am', s.soldDate || todayISO(), false)) +
            '<div class="preview"><div class="preview-title">VORAUSSICHTLICHER GEWINN / VERLUST</div>' +
            '<div class="preview-value" id="pv-value">–</div><div class="preview-detail" id="pv-detail"></div></div>';

        sheet({
            title: s.sold ? 'Verkauf bearbeiten' : 'Verkauf eintragen',
            body,
            tall: false,
            onMount(root) {
                const value = $('#pv-value', root), detail = $('#pv-detail', root);
                const upd = () => {
                    try {
                        const p = parseNum($('#f-price', root).value), fe = parseNum($('#f-fees', root).value);
                        const buy = db.purchaseCost(s), ship = db.shipping(s), mat = db.material(s);
                        const profit = p - fe - buy - ship - mat;
                        value.textContent = signed(profit);
                        value.className = 'preview-value ' + (profit < 0 ? 'neg' : 'pos');
                        detail.innerHTML = `Einkauf ${esc(money(buy))} · Versand ${esc(money(ship))} · Material ${esc(money(mat))}` +
                            '<br>(Versand &amp; Material kannst du im Reiter „Versand“ zuordnen)';
                    } catch (e) {
                        value.textContent = '–';
                        value.className = 'preview-value';
                        detail.textContent = '';
                    }
                };
                $('#f-price', root).addEventListener('input', upd);
                $('#f-fees', root).addEventListener('input', upd);
                upd();
            },
            onSave(root) {
                const r = reader(root);
                if (!r.t('price')) {
                    alertBox('Verkaufspreis fehlt', 'Bitte den Verkaufspreis eintragen.');
                    return false;
                }
                let p, fe;
                try {
                    p = parseNum(r.v('price'));
                    fe = parseNum(r.v('fees'));
                } catch (e) {
                    alertBox('Ungültige Eingabe', 'Bitte Zahlen eingeben, z. B. 149,90');
                    return false;
                }
                s.sold = true;
                s.salePrice = p;
                s.ebayFees = fe;
                s.soldDate = r.v('date') || todayISO();
                saveAndRefresh();
                toast('Verkauf gespeichert');
            },
        });
    }

    // ---------- Konvolut anlegen / bearbeiten ----------
    function openLotSheet(l) {
        if (!l) return;
        const isNew = !db.lots.includes(l);
        let info = '';
        if (!isNew) {
            const n = db.setsInLot(l);
            info = `<p class="foot-note">${plural(n, 'Set', 'Sets')} zugeordnet` +
                (n ? ` · Einkauf je Set ${esc(money(l.price / n))}` : '') + '</p>';
        }
        const body = group(null,
            F.text('name', 'Name', l.name, 'autocomplete="off" enterkeyhint="next"') +
            F.money('price', 'Gesamtpreis (€)', l.price, 'enterkeyhint="next"') +
            F.date('date', 'Kaufdatum', l.date) +
            F.text('source', 'Quelle (z. B. Kleinanzeigen)', l.source, 'autocomplete="off" enterkeyhint="next"') +
            F.text('notes', 'Notizen', l.notes, 'enterkeyhint="done"')) + info;

        sheet({
            title: isNew ? 'Neues Konvolut' : 'Konvolut bearbeiten',
            body,
            tall: false,
            onSave(root) {
                const r = reader(root);
                if (!r.t('name')) {
                    alertBox('Name fehlt', 'Bitte einen Namen eingeben.');
                    return false;
                }
                let p;
                try { p = parseNum(r.v('price')); } catch (e) {
                    alertBox('Ungültige Eingabe', 'Bitte den Gesamtpreis als Zahl eingeben, z. B. 45,00');
                    return false;
                }
                Object.assign(l, { name: r.t('name'), price: p, date: r.v('date'), source: r.t('source'), notes: r.t('notes') });
                if (isNew) db.lots.push(l);
                saveAndRefresh();
                toast(isNew ? 'Konvolut angelegt' : 'Änderungen gespeichert');
            },
        });
    }

    // ---------- Versand & Material eines Sets ----------
    function openShippingSheet(s) {
        if (!s) return;
        let type = 'VERSAND';
        let items = [];
        let root = null;

        const presetsHtml = () => (type === 'MATERIAL' ? MATERIAL_PRESETS : SHIPPING_PRESETS)
            .map(p => `<button type="button" class="preset" data-act="preset" data-value="${esc(p)}">${esc(p)}</button>`).join('');

        const body =
            '<div id="ship-content"></div>' +
            group('Neuer Eintrag',
                '<div class="field"><span class="field-label">Art</span><div class="segmented" id="ship-type">' +
                '<button type="button" class="on" data-act="type" data-type="VERSAND">Versand</button>' +
                '<button type="button" data-act="type" data-type="MATERIAL">Versandmaterial</button></div></div>' +
                '<div class="field"><label class="field-label" for="f-desc">Bezeichnung</label>' +
                '<input class="input" type="text" id="f-desc" autocomplete="off" enterkeyhint="next" placeholder="z. B. DHL Päckchen">' +
                `<div class="presets" id="ship-presets">${presetsHtml()}</div></div>` +
                F.money('amount', 'Betrag (€)', 0, 'enterkeyhint="done" data-enter="add"') +
                '<div class="field"><button type="button" class="btn btn-primary btn-block" data-act="add">Hinzufügen</button></div>');

        function render() {
            if (!db.findSet(s.id)) { L.close(); return; }
            items = db.itemsOf(s);
            const sh = db.shipping(s), ma = db.material(s);
            $('#ship-content', root).innerHTML =
                `<p class="sheet-sub">${esc((s.sold ? 'Verkauft' : 'Im Lager') + ' · ' + BT.COND[s.condition].short)}</p>` +
                `<div class="totals"><span>Versand ${esc(money(sh))}</span><span>Material ${esc(money(ma))}</span>` +
                `<span class="sum">Summe ${esc(money(sh + ma))}</span></div>` +
                group('Einträge', items.length
                    ? items.map((c, i) => '<div class="item"><div class="item-main">' +
                        `<span>${esc(BT.COST_TYPES[c.type])}</span><b>${esc(c.description || '–')}</b></div>` +
                        `<div class="item-amount">${esc(money(c.amount))}</div>` +
                        `<button type="button" class="item-del" data-act="del" data-idx="${i}" aria-label="Eintrag löschen">${ICON.trash}</button></div>`).join('')
                    : '<div class="item-empty">Noch keine Versand- oder Materialkosten.</div>');
        }

        function addItem() {
            const amountEl = $('#f-amount', root);
            let a;
            try { a = parseNum(amountEl.value); } catch (e) {
                alertBox('Ungültiger Betrag', 'Beispiel: 5,49');
                return;
            }
            if (a <= 0) {
                alertBox('Betrag fehlt', 'Bitte einen Betrag größer als 0 eintragen.');
                return;
            }
            const c = BT.newCost();
            c.setId = s.id;
            c.type = type;
            c.description = $('#f-desc', root).value.trim();
            c.amount = a;
            db.costs.push(c);
            amountEl.value = '';
            amountEl.blur();
            saveAndRefresh();
            toast(BT.COST_TYPES[c.type] + ' hinzugefügt');
        }

        function deleteItem(i) {
            const c = items[i];
            if (!c) return;
            confirmBox('Eintrag löschen?', BT.COST_TYPES[c.type] + ' · ' + (c.description || '–') + ' · ' + money(c.amount), 'Löschen', true)
                .then(ok => {
                    if (!ok) return;
                    const idx = db.costs.indexOf(c);
                    if (idx >= 0) db.costs.splice(idx, 1);
                    saveAndRefresh();
                });
        }

        const L = sheet({
            title: setTitle(s),
            body,
            cancelLabel: null,
            saveLabel: 'Fertig',
            saveStyle: 'text',
            backdropClose: true,
            onMount(r) {
                root = r;
                root._enterActions = { add: addItem };
                render();
            },
            actions: {
                add: addItem,
                del: btn => deleteItem(+btn.dataset.idx),
                preset: btn => { $('#f-desc', root).value = btn.dataset.value; },
                type: btn => {
                    type = btn.dataset.type;
                    $$('#ship-type button', root).forEach(b => b.classList.toggle('on', b === btn));
                    $('#ship-presets', root).innerHTML = presetsHtml();
                    $('#f-desc', root).value = '';
                },
            },
            onClose() { shipSheet = null; },
        });
        shipSheet = { render };
    }

    // ---------- Daten & Backup ----------
    let dataSheet = null;

    function openDataSheet() {
        let root = null;
        const info = (label, value, cls) => `<div class="info-row"><span>${esc(label)}</span><b class="${cls || ''}">${esc(value)}</b></div>`;
        function render() {
            const active = db.activeSets().length, sold = db.soldSets().length;
            const changed = meta.lastBackup && meta.modified > meta.lastBackup;
            const last = meta.lastBackup ? fmtDateTime(meta.lastBackup) + (changed ? ' (seitdem geändert)' : '') : 'noch nie';
            $('#data-content', root).innerHTML =
                (isIOS && !isStandalone
                    ? '<div class="install"><div><b>Hinweis:</b> Du nutzt BrickTracker gerade in Safari. Installiere die App zuerst über ' +
                    '<b>Teilen → „Zum Home-Bildschirm“</b> und importiere deine Daten dann dort. Safari und die installierte App haben getrennte Speicher.</div></div>'
                    : '') +
                group('Auf diesem Gerät',
                    info('Sets', `${db.sets.length} (${active} aktiv, ${sold} verkauft)`) +
                    info('Konvolute', String(db.lots.length)) +
                    info('Versand-/Materialposten', String(db.costs.length)) +
                    info('Letztes Backup', last, needsBackup() ? 'warn-text' : ''));
        }
        const body = '<div id="data-content"></div>' +
            group('Backup',
                '<div class="field"><button type="button" class="btn btn-primary btn-block" data-act="export">Backup exportieren</button>' +
                '<span class="hint">Speichert alle Daten als <b>bricktracker-data.txt</b> – am besten über „In Dateien sichern“ in iCloud Drive. ' +
                'Die Datei funktioniert auch mit der PC-Version.</span></div>') +
            group('Import',
                '<div class="field"><button type="button" class="btn btn-block" data-act="import">Daten importieren</button>' +
                '<span class="hint">Lädt eine bricktracker-data.txt (von der PC-Version oder aus einem Backup). ' +
                'Die aktuellen Daten in der App werden dabei ersetzt.</span></div>') +
            `<p class="foot-note">BrickTracker ${APP_VERSION} · Deine Daten bleiben nur auf diesem Gerät.</p>`;

        sheet({
            title: 'Daten & Backup',
            body,
            cancelLabel: null,
            saveLabel: 'Fertig',
            saveStyle: 'text',
            tall: false,
            backdropClose: true,
            onMount(r) {
                root = r;
                render();
            },
            actions: { export: () => exportData(), import: () => startImport() },
            onClose() { dataSheet = null; },
        });
        dataSheet = { render };
    }

    function backupDone() {
        meta.lastBackup = Date.now();
        saveMeta();
        refreshAll();
        toast('Backup erstellt');
    }

    function exportData() {
        const text = BT.serialize(db);
        let file = null;
        try { file = new File([text], BACKUP_NAME, { type: 'text/plain' }); } catch (e) { file = null; }
        if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
            navigator.share({ files: [file] }).then(backupDone, err => {
                if (err && err.name !== 'AbortError') {
                    downloadFile(text);
                    backupDone();
                }
            });
            return;
        }
        downloadFile(text);
        backupDone();
    }

    function downloadFile(text) {
        const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = BACKUP_NAME;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
    }

    function startImport() {
        const input = $('#import-file');
        input.value = '';
        input.click();
    }

    async function importFile(file) {
        let text;
        try { text = await file.text(); } catch (e) {
            alertBox('Import fehlgeschlagen', 'Die Datei konnte nicht gelesen werden.');
            return;
        }
        const data = BT.parse(text);
        if (!data.recognized) {
            alertBox('Keine BrickTracker-Daten', 'In dieser Datei wurden keine Einträge gefunden. Bitte die bricktracker-data.txt auswählen.');
            return;
        }
        const hasData = db.sets.length || db.lots.length || db.costs.length;
        let msg = `Die Datei enthält ${plural(data.sets.length, 'Set', 'Sets')}, ${plural(data.lots.length, 'Konvolut', 'Konvolute')} ` +
            `und ${plural(data.costs.length, 'Kostenposten', 'Kostenposten')}.`;
        if (hasData) {
            msg += `\n\nDie aktuellen Daten in der App (${plural(db.sets.length, 'Set', 'Sets')}, ` +
                `${plural(db.lots.length, 'Konvolut', 'Konvolute')}) werden dabei ersetzt.`;
        }
        const ok = await confirmBox('Daten importieren?', msg, hasData ? 'Ersetzen' : 'Importieren', !!hasData);
        if (!ok) return;
        if (hasData) {
            try { localStorage.setItem(PREV_KEY, BT.serialize(db)); } catch (e) { /* Sicherung optional */ }
        }
        db = BT.createStore(data);
        if (persist()) {
            meta.lastBackup = Date.now(); // Die importierte Datei ist selbst eine Sicherung
            saveMeta();
        }
        refreshAll();
        toast(plural(data.sets.length, 'Set', 'Sets') + ' importiert');
    }

    // ---------- Kurzmeldung ----------
    let toastTimer = 0;
    function toast(msg) {
        const t = $('#toast');
        t.textContent = msg;
        t.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
    }

    // ---------- Aktionen aus den Listen ----------
    function setMenu(s) {
        if (!s) return;
        actionSheet(setTitle(s), BT.COND[s.condition].short, [
            { label: 'Als verkauft markieren', style: 'primary', run: () => openSaleSheet(s) },
            { label: 'Bearbeiten', run: () => openSetSheet(s) },
            { label: 'Versand & Material', run: () => openShippingSheet(s) },
            { label: 'Löschen', style: 'destructive', run: () => deleteSet(s) },
        ]);
    }

    function soldMenu(s) {
        if (!s) return;
        actionSheet(setTitle(s), 'Verkauft am ' + (fmtDate(s.soldDate) || '–'), [
            { label: 'Verkauf bearbeiten', style: 'primary', run: () => openSaleSheet(s) },
            { label: 'Versand & Material', run: () => openShippingSheet(s) },
            { label: 'Zurück ins Lager', run: () => unsellSet(s) },
        ]);
    }

    function lotMenu(l) {
        if (!l) return;
        actionSheet(l.name, l.source || '', [
            { label: 'Bearbeiten', run: () => openLotSheet(l) },
            { label: 'Löschen', style: 'destructive', run: () => deleteLot(l) },
        ]);
    }

    function deleteSet(s) {
        confirmBox('Set löschen?', `„${setTitle(s)}“ wirklich löschen?`, 'Löschen', true).then(ok => {
            if (!ok) return;
            db.removeSet(s);
            saveAndRefresh();
            toast('Set gelöscht');
        });
    }

    function unsellSet(s) {
        confirmBox('Zurück ins Lager', `„${setTitle(s)}“ zurück ins Lager legen?\nVerkaufspreis und eBay-Gebühren werden gelöscht.`, 'Zurücklegen', false)
            .then(ok => {
                if (!ok) return;
                s.sold = false;
                s.soldDate = '';
                s.salePrice = 0;
                s.ebayFees = 0;
                saveAndRefresh();
                toast('Zurück im Lager');
            });
    }

    function deleteLot(l) {
        confirmBox('Konvolut löschen?', `Konvolut „${l.name}“ löschen?\nDie Sets bleiben erhalten, verlieren aber die Zuordnung (Einkaufspreis dann 0 €).`, 'Löschen', true)
            .then(ok => {
                if (!ok) return;
                db.removeLot(l);
                saveAndRefresh();
                toast('Konvolut gelöscht');
            });
    }

    // ---------- Ereignisse ----------
    document.addEventListener('click', e => {
        const el = e.target.closest('[data-action]');
        if (!el || el.closest('.layer')) return;
        const id = el.dataset.id;
        switch (el.dataset.action) {
            case 'new-set': openSetSheet(BT.newSet()); break;
            case 'new-lot': openLotSheet(BT.newLot()); break;
            case 'set-menu': setMenu(db.findSet(id)); break;
            case 'sold-menu': soldMenu(db.findSet(id)); break;
            case 'ship-open': openShippingSheet(db.findSet(id)); break;
            case 'lot-menu': lotMenu(db.findLot(id)); break;
            case 'data': openDataSheet(); break;
            case 'import': startImport(); break;
            case 'hide-install':
                meta.hideInstall = true;
                saveMeta();
                renderInstallHint();
                break;
            default: break;
        }
    });

    $$('.tab').forEach(t => t.addEventListener('click', () => showTab(t.dataset.tab)));

    [['dash-search', refreshDashboard], ['sold-search', refreshSold], ['ship-search', refreshShipping]].forEach(([id, fn]) => {
        const input = $('#' + id);
        input.addEventListener('input', fn);
        input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); });
    });

    $('#import-file').addEventListener('change', e => {
        const f = e.target.files && e.target.files[0];
        if (f) importFile(f);
    });

    // Tastatur: Sheets bleiben oberhalb der iPhone-Tastatur
    const vv = window.visualViewport;
    function syncViewport() {
        if (!vv) return;
        const s = document.documentElement.style;
        s.setProperty('--vv-height', vv.height + 'px');
        s.setProperty('--vv-top', vv.offsetTop + 'px');
    }
    if (vv) {
        vv.addEventListener('resize', syncViewport);
        vv.addEventListener('scroll', syncViewport);
        syncViewport();
    }
    document.addEventListener('focusin', e => {
        const t = e.target;
        if (!t.closest || !t.closest('.sheet-body') || !t.matches('input.input, textarea, select')) return;
        setTimeout(() => {
            if (document.activeElement === t) t.scrollIntoView({ block: 'center', behavior: 'smooth' });
        }, 350);
    });
    document.addEventListener('focusout', () => {
        setTimeout(() => {
            const a = document.activeElement;
            if (!a || !a.matches || !a.matches('input, textarea, select')) window.scrollTo(0, 0);
        }, 80);
    });

    let resizeTimer = 0;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => fitValues($('#page-' + currentTab)), 120);
    });

    // ---------- Start ----------
    load();
    renderInstallHint();
    refreshAll();

    // Offline-Fähigkeit (beim lokalen Testen nur mit ?sw aktiv, damit Änderungen sofort sichtbar sind)
    const isLocal = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    if ('serviceWorker' in navigator && location.protocol !== 'file:' && (!isLocal || /[?&]sw\b/.test(location.search))) {
        window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
    }
})();
