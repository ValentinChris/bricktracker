/*
 * BrickTracker – Daten, Speicherformat und Berechnungen.
 * Das Textformat ist identisch mit bricktracker-data.txt der PC-Version (Java),
 * Backups lassen sich also in beide Richtungen austauschen.
 */
(function (root) {
    'use strict';

    const CONDITIONS = [
        { id: 'NEU_OVP', label: 'Neu & ungeöffnet (MISB/NISB)', short: 'Neu · ungeöffnet', isNew: true },
        { id: 'NEU_BESCHAEDIGT', label: 'Neu mit beschädigter Verpackung', short: 'Neu · Box beschädigt', isNew: true },
        { id: 'GEBRAUCHT_KOMPLETT', label: 'Gebraucht – komplett', short: 'Gebraucht · komplett', isNew: false },
        { id: 'GEBRAUCHT_UNVOLLSTAENDIG', label: 'Gebraucht – unvollständig', short: 'Gebraucht · unvollständig', isNew: false },
        { id: 'NUR_TEILE', label: 'Nur Teile/Figuren', short: 'Nur Teile/Figuren', isNew: false },
    ];
    const COND = {};
    CONDITIONS.forEach(c => { COND[c.id] = c; });

    const COST_TYPES = { VERSAND: 'Versand', MATERIAL: 'Versandmaterial' };

    // Feldreihenfolge exakt wie LegoSet.toFields() / Lot.toFields() / CostItem.toFields()
    const SET_SCHEMA = [
        ['id', 'id'], ['setNumber', 's'], ['name', 's'], ['theme', 's'], ['condition', 'cond'], ['lotId', 's'], ['purchasePrice', 'n'],
        ['boxCondition', 's'], ['sealIntact', 'b'],
        ['complete', 'b'], ['checkedInventory', 'b'], ['cleaned', 'b'], ['smoker', 'b'], ['pets', 'b'], ['yellowing', 'b'], ['stickersApplied', 'b'],
        ['missingParts', 's'], ['wear', 's'],
        ['withBox', 'b'], ['withManual', 'b'], ['withStickerSheet', 'b'], ['extras', 's'],
        ['ebayItemNo', 's'], ['listedDate', 'd'],
        ['sold', 'b'], ['soldDate', 'd'], ['salePrice', 'n'], ['ebayFees', 'n'],
        ['notes', 's'],
    ];
    const LOT_SCHEMA = [['id', 'id'], ['name', 's'], ['price', 'n'], ['date', 'd'], ['source', 's'], ['notes', 's']];
    const COST_SCHEMA = [['setId', 's'], ['type', 'ctype'], ['description', 's'], ['amount', 'n']];

    function uuid() {
        const c = root.crypto;
        if (c && typeof c.randomUUID === 'function') return c.randomUUID();
        return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, ch => {
            const r = Math.random() * 16 | 0;
            return (ch === 'x' ? r : (r & 3 | 8)).toString(16);
        });
    }

    function blank(schema) {
        const o = {};
        for (const [k, t] of schema) {
            o[k] = t === 'n' ? 0 : t === 'b' ? false : t === 'id' ? uuid()
                : t === 'cond' ? 'NEU_OVP' : t === 'ctype' ? 'VERSAND' : '';
        }
        return o;
    }

    function newSet() {
        const s = blank(SET_SCHEMA);
        s.sealIntact = true;
        return s;
    }
    const newLot = () => blank(LOT_SCHEMA);
    const newCost = () => blank(COST_SCHEMA);

    // ---------- Text-Format ----------
    function esc(s) {
        return String(s).replace(/\\/g, '\\\\').replace(/\t/g, '\\t').replace(/\n/g, '\\n').replace(/\r/g, '');
    }

    function unesc(s) {
        let out = '';
        for (let i = 0; i < s.length; i++) {
            const c = s[i];
            if (c === '\\' && i + 1 < s.length) {
                const n = s[++i];
                out += n === 't' ? '\t' : n === 'n' ? '\n' : n;
            } else out += c;
        }
        return out;
    }

    function toNum(v) {
        const n = Number(v);
        return isFinite(n) ? n : 0;
    }

    /** Zahlen wie Javas Double.toString schreiben (600 -> "600.0"). */
    function numOut(n) {
        n = Number(n) || 0;
        return Number.isInteger(n) ? n.toFixed(1) : String(n);
    }

    function decode(schema, fields, init) {
        const o = init();
        schema.forEach(([k, t], i) => {
            const v = fields[i] == null ? '' : fields[i];
            switch (t) {
                case 'id': if (v) o[k] = v; break;
                case 'n': o[k] = v === '' ? 0 : toNum(v); break;
                case 'b': o[k] = v === '1'; break;
                case 'd': o[k] = /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : ''; break;
                case 'cond': o[k] = COND[v] ? v : 'NEU_OVP'; break;
                case 'ctype': o[k] = COST_TYPES[v] ? v : 'VERSAND'; break;
                default: o[k] = v;
            }
        });
        return o;
    }

    function encode(schema, o) {
        return schema.map(([k, t]) => t === 'n' ? numOut(o[k]) : t === 'b' ? (o[k] ? '1' : '0') : esc(o[k] == null ? '' : o[k]));
    }

    function parse(text) {
        const data = { sets: [], lots: [], costs: [], recognized: 0, skipped: 0 };
        String(text).replace(/^﻿/, '').split(/\r?\n/).forEach(line => {
            if (!line.trim()) return;
            const p = line.split('\t');
            const f = p.slice(1).map(unesc);
            if (p[0] === 'S') data.sets.push(decode(SET_SCHEMA, f, newSet));
            else if (p[0] === 'L') data.lots.push(decode(LOT_SCHEMA, f, newLot));
            else if (p[0] === 'C') data.costs.push(decode(COST_SCHEMA, f, newCost));
            else { data.skipped++; return; }
            data.recognized++;
        });
        return data;
    }

    function serialize(data) {
        const out = [];
        data.lots.forEach(l => out.push(['L'].concat(encode(LOT_SCHEMA, l)).join('\t')));
        data.sets.forEach(s => out.push(['S'].concat(encode(SET_SCHEMA, s)).join('\t')));
        data.costs.forEach(c => out.push(['C'].concat(encode(COST_SCHEMA, c)).join('\t')));
        return out.length ? out.join('\n') + '\n' : '';
    }

    // ---------- Datenbestand + Berechnungen (wie DataStore.java) ----------
    function createStore(data) {
        const db = {
            sets: data.sets || [],
            lots: data.lots || [],
            costs: data.costs || [],

            findLot(id) {
                if (!id) return null;
                return db.lots.find(l => l.id === id) || null;
            },
            findSet(id) {
                return db.sets.find(s => s.id === id) || null;
            },
            setsInLot(l) {
                return db.sets.filter(s => s.lotId === l.id).length;
            },
            removeSet(s) {
                db.sets.splice(db.sets.indexOf(s), 1);
                db.costs = db.costs.filter(c => c.setId !== s.id);
            },
            removeLot(l) {
                db.sets.forEach(s => { if (s.lotId === l.id) s.lotId = ''; });
                db.lots.splice(db.lots.indexOf(l), 1);
            },
            itemsOf(s) {
                return db.costs.filter(c => c.setId === s.id);
            },

            sumItems(s, type) {
                return db.costs.filter(c => c.setId === s.id && c.type === type).reduce((a, c) => a + c.amount, 0);
            },
            shipping(s) { return db.sumItems(s, 'VERSAND'); },
            material(s) { return db.sumItems(s, 'MATERIAL'); },

            /** Einkaufskosten: Einzelpreis oder gleichmäßiger Anteil am Konvolut. */
            purchaseCost(s) {
                const l = db.findLot(s.lotId);
                if (!l) return s.purchasePrice;
                return l.price / Math.max(1, db.setsInLot(l));
            },
            /** eBay-Gebühren + Versand + Material (eines verkauften Sets). */
            sellingCosts(s) {
                return s.ebayFees + db.shipping(s) + db.material(s);
            },
            /** Gewinn/Verlust eines verkauften Sets. */
            profit(s) {
                return s.salePrice - db.sellingCosts(s) - db.purchaseCost(s);
            },

            activeSets() { return db.sets.filter(s => !s.sold); },
            soldSets() { return db.sets.filter(s => s.sold); },

            totalIncome() {
                return db.soldSets().reduce((a, s) => a + s.salePrice, 0);
            },
            /** Alle Ausgaben: Einkäufe, eBay-Gebühren, Versand, Material. */
            totalExpenses() {
                let e = db.lots.reduce((a, l) => a + l.price, 0);
                e += db.sets.filter(s => !db.findLot(s.lotId)).reduce((a, s) => a + s.purchasePrice, 0);
                e += db.soldSets().reduce((a, s) => a + s.ebayFees, 0);
                e += db.costs.reduce((a, c) => a + c.amount, 0);
                return e;
            },
            realizedProfit() {
                return db.soldSets().reduce((a, s) => a + db.profit(s), 0);
            },
            stockValue() {
                return db.activeSets().reduce((a, s) => a + db.purchaseCost(s), 0);
            },

            lotStats(l) {
                const st = { total: 0, sold: 0, invested: l.price, revenue: 0, costs: 0, profit: 0 };
                db.sets.forEach(s => {
                    if (s.lotId !== l.id) return;
                    st.total++;
                    if (s.sold) {
                        st.sold++;
                        st.revenue += s.salePrice;
                        st.costs += db.sellingCosts(s);
                    }
                });
                st.profit = st.revenue - st.costs - st.invested;
                return st;
            },
        };
        return db;
    }

    root.BT = {
        CONDITIONS, COND, COST_TYPES,
        newSet, newLot, newCost, uuid,
        parse, serialize, createStore,
    };
})(typeof window !== 'undefined' ? window : globalThis);
