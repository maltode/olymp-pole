// Запасной путь (23.12.2026). Сайт сначала обращается к боту на Cloudflare. Не ответил за 5,5 секунды: сам идёт
// на второй адрес в Яндекс Облаке, бот забирает заявку оттуда раз в минуту. Номер заявки один на оба пути,
// поэтому двух записей не бывает. ZAP = '' : запасной путь выключен, сайт работает как раньше,
// только не ждёт вечно: через 10 секунд тишины показывает телефон.
(function () {
  'use strict';
  window.Zapas = function (n) {
    // n: { osn: адрес Cloudflare, zap: адрес Яндекса, klient, poluchilos(zapis, res): заявка дошла позже }
    var SROK = 5500, PODSTRAHOVKA = 2500, DOLGO = 150e3, HRANIT = 24 * 3600e3;
    var KL = 'zapas:' + n.klient, molchit = 0, V = {}, idet = {}, zakryty = {};

    // Запрос целиком: ответ считается, только если дочитан до конца и это JSON (обрыв на 16 КБ сюда же)
    function zapros(url, opts, srok) {
      return new Promise(function (ok, net) {
        var ctl = 'AbortController' in window ? new AbortController() : null;
        var t = setTimeout(function () { net(new Error('molchit')); if (ctl) ctl.abort(); }, srok);
        opts = opts || {}; opts.cache = 'no-store'; if (ctl) opts.signal = ctl.signal;
        fetch(url, opts).then(function (r) {
          return r.text().then(function (x) { clearTimeout(t); ok({ s: r.status, j: JSON.parse(x) }); });
        }).catch(function (e) { clearTimeout(t); net(e); });
      });
    }
    // text/plain: браузер не шлёт перед заявкой пробный запрос OPTIONS. Он лишний круг, а если адрес молчит, Chrome
    // держит его минутами и новые запросы к тому же адресу встают в очередь (поймано на стенде 23.12). Бот читает тело сам
    function post(url, telo, srok, zhivuchij) {
      var o = { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(telo) };
      if (zhivuchij) o.keepalive = true;  // дойдёт, даже если страницу тут же закрыли
      return zapros(url, o, srok);
    }

    // Недосланные заявки лежат в браузере человека. Как только хоть один адрес принял, имя и телефон отсюда стираем
    function spisok() {
      try { return (JSON.parse(localStorage.getItem(KL)) || []).filter(function (z) { return Date.now() - z.ts < HRANIT && (!z.do || Date.now() < z.do); }); } catch (e) { return V.s || []; }
    }
    function sohranit(s) { V.s = s; try { if (s.length) localStorage.setItem(KL, JSON.stringify(s)); else localStorage.removeItem(KL); } catch (e) { /* приватный режим: живёт до закрытия страницы */ } }
    function ubrat(nom) { sohranit(spisok().filter(function (z) { return z.nom !== nom; })); }
    function zapisat(z) { if (!n.zap) return; ubrat(z.nom); sohranit(spisok().concat([z])); }
    function novyj() {
      if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
      var a = new Uint8Array(16); (window.crypto || { getRandomValues: function (b) { for (var i = 0; i < b.length; i++) b[i] = Math.random() * 256; } }).getRandomValues(a);
      return [].map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    }
    function s(o, k, v) { var r = {}; for (var i in o) r[i] = o[i]; r[k] = v; return r; }

    // Одна доставка: cb('gotovo', {s, j}) | cb('prinyato', {zaderzhka}) | cb('medlenno') | cb('net') | cb('dolgo')
    function dostavit(z, cb) {
      var konec = false, poshla = false, yaNet = false, cfNet = false;
      idet[z.nom] = 1;
      function gotovo(res) {
        if (konec) return; konec = true; delete idet[z.nom]; ubrat(z.nom);
        if (zakryty[z.nom]) return; zakryty[z.nom] = 1;  // ответили оба адреса: человеку показываем первый ответ
        cb('gotovo', res);
      }
      // Cloudflare отказал («время занято»), а заявка уже ушла и в Яндекс: снимаем её оттуда, человек выберет другое
      function izCF(res) { if (poshla && !konec && res.s >= 400) post(n.zap + '/zayavka', { klient: n.klient, put: z.put, nom: z.nom, otmena: true }, 9000, true).catch(function () {}); gotovo(res); }
      function sprosit(raz) {
        if (konec) return;
        if (raz === 30) cb('dolgo');
        if (raz > 60) { delete idet[z.nom]; return; }
        setTimeout(function () {
          zapros(n.zap + '/itog/' + z.nom, {}, 8000).then(function (r) { if (r.s === 200 && r.j.itog) gotovo(r.j.itog); else sprosit(raz + 1); }, function () { sprosit(raz + 1); });
        }, raz < 30 ? 5000 : 15000);
      }
      function oba() { if (yaNet && !konec) { delete idet[z.nom]; cb('net'); } }
      function cherezYandeks() {
        if (poshla || konec) return; poshla = true;
        if (!n.zap) { yaNet = true; if (cfNet) oba(); return; }
        cb('medlenno');
        post(n.zap + '/zayavka', { klient: n.klient, put: z.put, nom: z.nom, telo: z.telo }, 7000, true).then(function (r) {
          if (konec) return;
          if (r.s === 202 && r.j.prinyato) {
            zapisat({ nom: z.nom, put: z.put, opis: z.opis, ts: z.ts, sost: 'zhdet' });  // имя и телефон больше не храним
            cb('prinyato', { zaderzhka: !!r.j.zaderzhka }); sprosit(0);
          } else if (r.s === 400 || r.s === 413 || r.s === 429) gotovo(r);
          else { yaNet = true; oba(); }
        }, function () { yaNet = true; oba(); });
      }
      // Страховка на случай, если страницу закроют посреди отправки: заявка уже лежит в браузере
      zapisat(z);
      if (n.zap) setTimeout(cherezYandeks, Date.now() - molchit < 300e3 ? 0 : SROK);
      post(n.osn + z.put, s(z.telo, 'nom', z.nom), n.zap ? 25000 : 10000, false).then(function (r) {
        molchit = 0;
        if (r.s >= 500) { cfNet = true; if (n.zap) cherezYandeks(); else { yaNet = true; oba(); } return; }
        izCF(r);  // ответил даже поздно: это окончательный ответ
      }, function () { molchit = Date.now(); cfNet = true; if (n.zap) cherezYandeks(); else { yaNet = true; oba(); } });
    }

    return {
      zapros: zapros,
      doshlem: !!n.zap,  // выключено: обещать «отправим сами» нельзя
      // Расписание: сначала Cloudflare, через 2,5 секунды тишины рядом спрашиваем снимок. cb(данные, null | время снимка)
      poluchit: function (put, cb) {
        var est = false, zhdem = 1, sprosili = false;
        function net() { if (!--zhdem && !est) cb(null); }
        function snimok() {
          if (sprosili || est || !n.zap) return; sprosili = true; zhdem++;
          zapros(n.zap + '/snimok/' + n.klient, {}, 9000).then(function (r) {
            if (est) return;
            if (r.s !== 200 || !r.j.dannye) return net();
            est = true; cb(r.j.dannye, r.j.ts);
          }, net);
        }
        var t = setTimeout(snimok, PODSTRAHOVKA), t2 = setTimeout(function () { molchit = Date.now(); }, SROK);
        zapros(n.osn + put, {}, n.zap ? 20000 : 10000).then(function (r) {
          clearTimeout(t); clearTimeout(t2);
          if (r.s !== 200) throw 0;
          molchit = 0; est = true; cb(r.j, null);
        }).catch(function () { clearTimeout(t); clearTimeout(t2); molchit = Date.now(); snimok(); net(); });
      },
      // Заявка. opis: строка для человека («24 декабря, 18:00, Pole sport»), godna: до какого времени её есть смысл досылать
      otpravit: function (put, telo, opis, godna, cb) {
        var klyuch = JSON.stringify(telo), bylo = spisok().filter(function (z) { return z.put === put && z.telo; });
        var ta = bylo.filter(function (z) { return JSON.stringify(z.telo) === klyuch; })[0];
        bylo.forEach(function (z) { if (z !== ta) ubrat(z.nom); });  // человек исправил данные: старую не досылаем
        dostavit(ta || { nom: novyj(), put: put, telo: telo, opis: opis, ts: Date.now(), do: godna || 0 }, cb);
      },
      zabyt: function () { sohranit(spisok().filter(function (z) { return !z.telo; })); },
      // Досылка: при открытии страницы, когда вернулся интернет и раз в 30 секунд, пока страница открыта
      sledit: function () {
        function krug() {
          if (!n.zap) return;
          spisok().forEach(function (z) {
            if (idet[z.nom]) return;
            if (z.telo) { dostavit(z, function (chto, res) { if (chto === 'gotovo' || chto === 'prinyato') n.poluchilos(z, chto, res); }); return; }
            idet[z.nom] = 1;
            zapros(n.zap + '/itog/' + z.nom, {}, 8000).then(function (r) {
              delete idet[z.nom];
              if (r.s === 200 && r.j.itog) { ubrat(z.nom); n.poluchilos(z, 'gotovo', r.j.itog); } else if (r.s === 404) ubrat(z.nom);
            }, function () { delete idet[z.nom]; });
          });
        }
        krug(); window.addEventListener('online', krug); setInterval(krug, 30000);
      }
    };
  };
})();
