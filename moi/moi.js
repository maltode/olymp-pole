// Страница ученика Olymp Pole «Мои записи» (29.11, просьба Софии). Открывается из бота кнопкой «Открыть «Мои записи»»:
// Telegram передаёт подпись (initData), сервер по ней находит номер, которым ученик поделился в боте,
// и отдаёт его ближайшие записи, абонемент и прошедшие занятия. Запись можно отменить: «Не смогу прийти».
(function () {
  var API = (location.hostname === 'localhost' || location.hostname === '127.0.0.1') ? 'http://127.0.0.1:8797' : 'https://olymp-pole-bot.capybaria-bot.workers.dev';
  var SAJT = '../';
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var DN = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
  var MES = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  var d = function (iso) { return new Date(iso + 'T00:00:00Z'); };
  var addDays = function (iso, n) { return new Date(d(iso).getTime() + n * 864e5).toISOString().slice(0, 10); };
  var den = function (iso) { var x = d(iso); return DN[x.getUTCDay()] + ', ' + x.getUTCDate() + ' ' + MES[x.getUTCMonth()]; };
  var bezNulya = function (t) { return String(t).replace(/^0/, ''); };

  var tgw = window.Telegram && window.Telegram.WebApp;
  if (tgw) { try { tgw.ready(); tgw.expand(); tgw.setHeaderColor('#14100E'); tgw.setBackgroundColor('#14100E'); } catch (e) { /* старый Telegram */ } }
  var init = tgw && tgw.initData;

  function pokazat(id) { ['zagruzka', 'vne', 'nomer', 'ekran'].forEach(function (s) { $('#' + s).hidden = s !== id; }); }
  if (!init) { pokazat('vne'); return; }

  $('#v-bot').addEventListener('click', function () { try { tgw.close(); } catch (e) { location.href = 'https://t.me/OlympePoleBot'; } });

  // внешние ссылки (сайт студии) открываем в браузере, а не внутри мини-приложения
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[data-vnesh]');
    if (!a || !tgw || !tgw.openLink) return;
    e.preventDefault();
    tgw.openLink(a.href);
  });

  var soobshT;
  function soobsh(t) {
    var el = $('#soobsh');
    el.textContent = t; el.classList.add('vid');
    clearTimeout(soobshT); soobshT = setTimeout(function () { el.classList.remove('vid'); }, 3500);
  }
  function sprosit(t, ok) {
    if (tgw && tgw.showConfirm) { try { tgw.showConfirm(t, function (da) { if (da) ok(); }); return; } catch (e) { /* ниже */ } }
    if (window.confirm(t)) ok();
  }
  function zapros(put, telo) {
    // сервер молчит: через 15 секунд показываем «Не получилось загрузить», а не вечную загрузку
    var ctl = 'AbortController' in window ? new AbortController() : null, srok = setTimeout(function () { if (ctl) ctl.abort(); }, 15000);
    return fetch(API + put, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Tg-Init': init }, body: JSON.stringify(telo || {}), signal: ctl ? ctl.signal : undefined })
      .then(function (r) { return r.json().then(function (j) { clearTimeout(srok); return { status: r.status, j: j }; }); });
  }

  var STATUS = { new: 'ждёт подтверждения', ok: 'подтверждена', wait: 'лист ожидания' };
  var STATUS_MT = { new: 'mt', ok: 'mt ok', wait: 'mt zol' };
  var BYLO = { byl: 'посещение отмечено', net: 'пропуск' };

  function denZag(iso, today) {
    if (iso === today) return 'Сегодня, ' + den(iso);
    if (iso === addDays(today, 1)) return 'Завтра, ' + den(iso);
    return den(iso).replace(/^./, function (c) { return c.toUpperCase(); });
  }

  function kartaZap(z) {
    var mt = z.otmeneno ? '<span class="mt err">занятие отменено студией</span>' : '<span class="' + STATUS_MT[z.status] + '">' + STATUS[z.status] + '</span>';
    var tekst = z.otmeneno ? '<p>Студия отменила это занятие. Если есть вопросы, напишите студии.</p>'
      : z.status === 'wait' ? '<p>Мест пока нет. Если место освободится, студия напишет.</p>'
      : z.status === 'new' ? '<p>Студия скоро подтвердит запись.</p>' : '';
    return '<div class="zan' + (z.otmeneno ? ' otm' : '') + '"><div class="zan-shapka"><b>' + esc(bezNulya(z.time)) + '–' + esc(bezNulya(z.end)) + ' ' + esc(z.title) + '</b>' +
      (z.trainer ? '<span>' + esc(z.trainer) + '</span>' : '') + '</div>' +
      '<div class="zan-telo"><div class="metki">' + mt + '</div>' + tekst +
      (z.otmeneno ? '' : '<div class="deystviya"><button type="button" class="btn btn--opas btn--mal" data-otm="' + z.id + '" data-chto="' + esc(den(z.date) + ', ' + z.time + ' ' + z.title) + '">Не смогу прийти</button></div>') +
      '</div></div>';
  }

  function kartaAb(a) {
    var tochki = '';
    for (var i = 0; i < a.total; i++) tochki += '<i' + (i < a.used ? ' class="z"' : '') + '></i>';
    var srok = a.active
      ? (a.nachat_do ? '30 дней начнутся с первого занятия, но не позже ' + den(a.nachat_do) + '.' : a.until ? 'Действует до ' + den(a.until) + ' включительно.' : 'Без срока.')
      : a.konec === 'srok' ? 'Срок закончился ' + den(a.until) + '.' : a.konec === 'used' ? 'Все занятия использованы.' : 'Абонемент закрыт.';
    var zam = a.zamorozka ? '<p>Заморозка: ' + den(a.zamorozka) + '.</p>' : '';
    if (a.spravki) zam += '<p>Абонемент замораживался: ' + a.spravki.split(',').map(function (x) { var p = x.split('..'); return 'с ' + den(p[0]) + ' по ' + den(p[1]); }).join(', ') + '.</p>';
    var daty = a.dates.length ? '<p>Посещения: ' + a.dates.map(function (x) { var y = d(x); return y.getUTCDate() + '.' + String(y.getUTCMonth() + 1).padStart(2, '0'); }).join(', ') + '</p>' : '<p>Посещений по абонементу пока нет.</p>';
    var kupit = a.active ? '' : '<p><a class="ssylka" data-vnesh href="' + SAJT + '#ceny">Цены и абонементы</a></p>';
    return '<div class="ab' + (a.active ? '' : ' neakt') + '"><div class="ab-v"><b>Абонемент №' + a.nomer + '</b><span>на ' + a.total + ' занятий</span></div>' +
      '<div class="ab-chislo"><b>' + a.left + '</b><span>' + (a.active ? 'осталось из ' + a.total : 'осталось') + '</span></div>' +
      '<div class="tochki kr" aria-hidden="true">' + tochki + '</div>' +
      '<p>' + srok + '</p>' + zam + daty + kupit + '</div>';
  }

  function narisovat(j) {
    $('#privet').textContent = j.name ? j.name + ', ваши записи' : 'Мои записи';
    document.title = 'Мои записи · Olymp Pole';

    if (j.skoro.length) {
      var dni = {}, poryadok = [];
      j.skoro.forEach(function (z) { if (!dni[z.date]) { dni[z.date] = []; poryadok.push(z.date); } dni[z.date].push(z); });
      $('#skoro').innerHTML = poryadok.map(function (iso) {
        return '<h3 class="den-zag">' + denZag(iso, j.today) + '</h3>' + dni[iso].map(kartaZap).join('');
      }).join('');
    } else {
      $('#skoro').innerHTML = '<div class="ab"><p>Ближайших записей нет.</p><div class="knopki"><a class="btn" data-vnesh href="' + SAJT + '#raspisanie">Записаться на занятие</a></div></div>';
    }

    $('#abon').innerHTML = j.abon.length ? j.abon.map(kartaAb).join('')
      : '<div class="ab"><p>Абонемента на ваш номер нет. Купить абонемент можно в студии, а на сайте видно цены.</p><p><a class="ssylka" data-vnesh href="' + SAJT + '#ceny">Цены и абонементы</a></p></div>';

    $('#bylo-blok').hidden = !j.bylo.length;
    $('#bylo').innerHTML = j.bylo.map(function (z) {
      return '<li><b>' + den(z.date) + ', ' + esc(bezNulya(z.time)) + ' ' + esc(z.title) + '</b><span>' + (BYLO[z.status] || 'прошло') + '</span></li>';
    }).join('');

    $('#podval').innerHTML = 'Показаны записи на номер ' + esc(j.phone) + ', которым вы поделились в боте. Записывались на другой номер? ' +
      '<a data-vnesh href="' + SAJT + '#kontakty">Напишите студии</a>.';
    pokazat('ekran');
  }

  function zagruzit() {
    return zapros('/moi').then(function (x) {
      if (x.status === 404 && x.j.error === 'nomer') { pokazat('nomer'); return; }
      if (!x.j.ok) throw 0;
      narisovat(x.j);
    }).catch(function () {
      $('#zagruzka').innerHTML = '<p>Не получилось загрузить. Проверьте интернет и откройте страницу ещё раз.</p>';
      pokazat('zagruzka');
    });
  }

  // «Не смогу прийти»: спросить, отменить, обновить список
  $('#skoro').addEventListener('click', function (e) {
    var b = e.target.closest('[data-otm]');
    if (!b) return;
    sprosit('Отменить запись: ' + b.getAttribute('data-chto') + '? Место освободится для другого человека.', function () {
      b.disabled = true;
      zapros('/moi_otmena', { id: +b.getAttribute('data-otm') }).then(function (x) {
        if (x.j.ok) { soobsh('Запись отменена. Будем ждать вас в другой раз!'); return zagruzit(); }
        b.disabled = false;
        soobsh(x.j.error === 'pozdno' ? 'Занятие уже началось, отменить нельзя.' : 'Не получилось отменить. Напишите студии.');
      }).catch(function () { b.disabled = false; soobsh('Нет связи. Попробуйте ещё раз.'); });
    });
  });

  zagruzit();
})();
