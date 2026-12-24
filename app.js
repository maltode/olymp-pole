// Olymp Pole: цены с выбором, расписание со свободными местами, запись, окна «персональное» и «мой абонемент».
// Данные берём с сервера студии (Cloudflare Worker). Расписание София меняет в кабинете бота, сайт обновляется сам.
(function () {
  'use strict';
  // На компьютере разработчика (localhost) — локальная копия сервера с тестовой базой
  var API = (location.hostname === 'localhost' || location.hostname === '127.0.0.1') ? 'http://127.0.0.1:8797' : 'https://olymp-pole-bot.capybaria-bot.workers.dev';
  // Второй адрес в Яндекс Облаке: туда сайт идёт сам, если Cloudflare не ответил. '' = запасной путь выключен
  var ZAP = (location.hostname === 'localhost' || location.hostname === '127.0.0.1') ? 'http://127.0.0.1:8798' : 'https://d5d8ipgm6h117lulucjk.pzzsjmlr.apigw.yandexcloud.net';
  var Z = window.Zapas({ osn: API, zap: ZAP, klient: 'olymp', poluchilos: doshlo });
  var KONTAKTY = 'позвоните <a class="v-tekste" href="tel:+79602408032">+7&nbsp;960&nbsp;240-80-32</a> или напишите во <a class="v-tekste" href="https://vk.ru/olymppole" target="_blank" rel="noopener">ВКонтакте</a>';
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return [].slice.call(document.querySelectorAll(s)); };
  var html = document.documentElement;
  // ?vse — показать все блоки сразу (для скриншотов-проверок)
  if (location.search.indexOf('vse') > -1) html.classList.add('vse');

  // плавное появление блоков
  var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
    es.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } });
  }, { threshold: 0.1 }) : null;
  $$('.rv').forEach(function (el) { io ? io.observe(el) : el.classList.add('in'); });

  // ---------- справочники ----------
  var DN = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
  var DN_FULL = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];
  var MES = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  var LV = { nach: 'начинающие', prod: 'продолжающие', profi: 'профи' };
  var URS = {
    // описания уровней — слова Софии (ТЗ 26.11, п. 11)
    nach: { num: 'I', imya: 'Начинающие', opis: 'Подходит для людей, которые никогда не занимались спортом или имеют небольшой опыт занятий. Иметь специальную подготовку необязательно.' },
    prod: { num: 'II', imya: 'Продолжающие', opis: 'Подходит для учеников, владеющих техникой основных базовых элементов (например: рогатка, шолдер, флаг).' },
    profi: { num: 'III', imya: 'Профи', opis: 'Подходит для учеников, уверенно владеющих техникой большинства базовых элементов.' }
  };
  var TARIFY = {
    razovoe: { imya: 'Разовое занятие', kratko: 'разовое занятие, 1 200 ₽, оплата за 24 часа до занятия' },
    razovoe15: { imya: 'Разовое занятие 1,5 часа', kratko: 'разовое занятие 1,5 часа, 1 500 ₽, оплата за 24 часа до занятия' },
    kupit4: { imya: 'Абонемент на 4 занятия', kratko: 'абонемент на 4 занятия, 4 200 ₽ в студии' },
    kupit8: { imya: 'Абонемент на 8 занятий', kratko: 'абонемент на 8 занятий, 8 000 ₽ в студии' }
  };

  function dlit(m) { return m === 60 ? '1 час' : m === 90 ? '1,5 часа' : m === 120 ? '2 часа' : m + ' мин'; }
  function levelText(l) { return l ? l.split(',').map(function (x) { return LV[x] || x; }).join(' и ') : 'все уровни'; }
  function d(iso) { return new Date(iso + 'T00:00:00Z'); }
  function dataLong(iso) { var x = d(iso); return DN[x.getUTCDay()] + ', ' + x.getUTCDate() + ' ' + MES[x.getUTCMonth()]; }
  function dataKor(iso) { var x = d(iso); return x.getUTCDate() + ' ' + MES[x.getUTCMonth()]; }
  function addDays(iso, n) { var x = d(iso); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
  function vremya(t) { return t.replace(/^0/, ''); }
  function mest(n) { var a = n % 10, b = n % 100; return (a === 1 && b !== 11) ? 'место' : (a >= 2 && a <= 4 && (b < 12 || b > 14)) ? 'места' : 'мест'; }
  // неразрывные пробелы: «1 500 ₽» не переносится по частям
  function rub(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ₽'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function cifry(v) { var c = String(v).replace(/\D/g, ''); if (c.length === 10 && c[0] === '9') c = '7' + c; return c; }
  function telOk(v) { return /^[78]\d{10}$/.test(cifry(v)); }
  function endT(t, dur) { var m = +t.slice(0, 2) * 60 + +t.slice(3) + dur; return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2); }

  // время Петербурга, где бы ни открыли страницу
  var NOW = new Date(Date.now() + 3 * 3600e3);
  var nowMin = NOW.getUTCHours() * 60 + NOW.getUTCMinutes();
  var st = $('#seychas');
  if (nowMin >= 480 && nowMin < 1320) { st.textContent = 'Открыто до 22:00'; st.classList.add('on'); }
  else st.textContent = 'Откроемся в 8:00';

  // ---------- состояние ----------
  var D = null, lv = '', ned = 0, den = 0, vybor = null, dni = [], tarif = null;

  function podhodit(i) { return !lv || !i.level || i.level.split(',').indexOf(lv) > -1; }
  function naDen(iso) { return D.items.filter(function (i) { return i.date === iso; }); }

  function zagruzit(cb) {
    Z.poluchit('/raspisanie', function (j, ts) {
      if (j && ts) j = izSnimka(j);
      if (!j || !j.groups) { if (!D) $('#zanyatiya').innerHTML = '<li class="pustoj">Не получилось загрузить расписание. Обновите страницу, ' + KONTAKTY + '.</li>'; return; }
      D = j; proVremya(ts); cb && cb();
    });
  }
  // Снимок мог быть сделан раньше: сегодняшний день и прошедшие занятия считаем по часам
  function izSnimka(j) {
    var t = new Date(Date.now() + 3 * 3600e3), seg = t.toISOString().slice(0, 10), min = t.getUTCHours() * 60 + t.getUTCMinutes() + 30;
    var items = j.items.filter(function (i) { return i.date > seg || (i.date === seg && +i.time.slice(0, 2) * 60 + +i.time.slice(3) >= min); });
    return items.length || !j.items.length ? { today: seg, groups: j.groups, items: items } : null;  // студия сама убрала все занятия: это не сбой
  }
  // Человеку видно, на какое время показаны места
  function proVremya(ts) {
    var el = $('#na-vremya');
    if (!el) { el = document.createElement('p'); el.id = 'na-vremya'; el.className = 'melko'; el.style.marginBottom = '16px'; $('#zanyatiya').insertAdjacentElement('beforebegin', el); }
    el.hidden = !ts; if (!ts) return;
    var t = new Date(ts + 3 * 3600e3).toISOString(), den = t.slice(0, 10) === D.today ? '' : dataKor(t.slice(0, 10)) + ', ';
    el.textContent = 'Свободные места на ' + den + t.slice(11, 16) + '. ' + (Date.now() - ts > 600e3 ? 'С тех пор они могли измениться.' : 'При записи проверим ещё раз.');
  }

  // ---------- уровни ----------
  function gruppyUrovnya(code) {
    return D ? D.groups.filter(function (g) { return g.level && g.level.split(',').indexOf(code) > -1; }) : [];
  }
  function risovatUroven() {
    $$('.st').forEach(function (b) { b.setAttribute('aria-checked', b.dataset.lv === lv); });
    $$('#chipy .chip').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.lvSet === lv); });
    var opis = $('#opis');
    if (lv) {
      var u = URS[lv], gg = gruppyUrovnya(lv);
      opis.innerHTML = '<p class="kik">' + u.num + ' уровень</p><h3>' + u.imya + '</h3><p>' + u.opis + '</p>' +
        (gg.length ? '<p class="kik">Группы</p><p>' + gg.map(function (g) { return DN[g.dow] + ' ' + vremya(g.time) + (g.trainer ? ' (' + esc(g.trainer) + ')' : ''); }).join(', ') + '</p>' : '') +
        '<a class="ssylka" href="#raspisanie">Записаться в группу</a>';
    } else {
      opis.innerHTML = '<p class="kik">Все уровни</p><h3>Выберите свой уровень</h3><p>Нажмите на уровень слева, и в расписании останутся только подходящие группы. Если сомневаетесь, начните с группы для начинающих: тренер на занятии подскажет, куда двигаться дальше.</p>';
    }
  }

  // ---------- дни: 7 штук, «эти» или «следующие» ----------
  function risovatDni() {
    var s = ned * 7;
    $('#dni').innerHTML = dni.slice(s, s + 7).map(function (iso, k) {
      var i = s + k, x = d(iso);
      var n = naDen(iso).filter(function (z) { return podhodit(z) && !z.cancelled; }).length;
      return '<button type="button" class="den' + (n ? '' : ' pusto') + (i === 0 ? ' segodnya' : '') + '" role="tab" aria-selected="' + (i === den) + '" data-den="' + i + '" aria-label="' + dataLong(iso) + ', групп: ' + n + '">' +
        '<small>' + DN[x.getUTCDay()] + '</small><b>' + x.getUTCDate() + '</b><span class="den-n">' + (n ? n + ' ' + (n === 1 ? 'группа' : n < 5 ? 'группы' : 'групп') : 'нет') + '</span></button>';
    }).join('');
    // все оставшиеся занятия сегодня отменены: «Открыто до 22:00» было бы неправдой
    var seg = naDen(D.today);
    if (seg.length && seg.every(function (z) { return z.cancelled; })) { st.textContent = 'Сегодня занятий нет'; st.classList.remove('on'); }
    $$('.nedeli button').forEach(function (b) { b.setAttribute('aria-pressed', +b.dataset.ned === ned); });
    $('#den-zag').textContent = (den === 0 ? 'Сегодня, ' : den === 1 ? 'Завтра, ' : '') + dataLong(dni[den]);
  }

  // ---------- занятия выбранного дня: каждое отдельной карточкой ----------
  function mestaTekst(g) {
    if (g.cancelled) return '<span class="mesta-t net">Занятие отменено</span>';
    if (!g.free) return '<span class="mesta-t net">Мест нет</span>';
    var malo = g.free <= 2;
    return '<span class="mesta-t' + (malo ? ' malo' : '') + '"><span>' + (malo ? 'Осталось ' : 'Свободно ') + g.free + ' ' + mest(g.free) + ' <small>из ' + g.mest + '</small></span></span>';
  }
  function risovatGruppy() {
    var gg = naDen(dni[den]).filter(podhodit);
    var el = $('#zanyatiya');
    if (!gg.length && !D.items.some(function (x) { return !x.cancelled; })) {  // каникулы: занятий нет совсем
      el.innerHTML = '<li class="pustoj">В ближайшие две недели занятий нет. Когда откроется запись, подскажет студия: ' + KONTAKTY + '.</li>';
      return;
    }
    if (!gg.length) {
      var drugie = lv ? naDen(dni[den]).filter(function (x) { return !x.cancelled; }) : [];
      el.innerHTML = '<li class="pustoj">' + (drugie.length
        ? 'Для уровня «' + URS[lv].imya + '» в этот день групп нет. Есть для других уровней: ' + drugie.map(function (x) { return vremya(x.time) + ' ' + esc(x.title) + ' (' + levelText(x.level) + ')'; }).join(', ') + '. <button type="button" class="ssylka" data-lv-set="">Показать все уровни</button>'
        : (den === 0 ? 'На сегодня подходящих групп больше нет.' : 'В этот день подходящих групп нет.') + ' <button type="button" class="ssylka" data-blizh>Показать ближайшее занятие</button>') + '</li>';
      return;
    }
    el.innerHTML = gg.map(function (g) {
      var moya = vybor && vybor.gid === g.gid && vybor.date === g.date;
      var knopka = g.cancelled ? '' : '<button type="button" class="btn' + (g.free ? '' : ' btn--kontur') + '" data-id="' + g.gid + '|' + g.date + '">' + (moya ? 'Выбрано' : g.free ? 'Записаться' : 'В лист ожидания') + '</button>';
      return '<li class="zn' + (g.cancelled ? ' otm' : g.free ? '' : ' polno') + (moya ? ' vybrano' : '') + '">' +
        '<div class="zn-vr"><time>' + vremya(g.time) + '</time><small>до ' + vremya(g.end) + '</small></div>' +
        '<div class="zn-o"><b>' + esc(g.title) + '</b><span class="zn-meta"><span class="ur">' + levelText(g.level) + '</span>' +
        (g.trainer ? '<span>' + esc(g.trainer) + '</span>' : '') + (g.price !== 1200 ? '<span>' + rub(g.price) + '</span>' : '') + (g.abon ? '' : '<span class="razovo">' + dlit(g.dur) + ', только разово</span>') + '</span></div>' +
        '<div class="zn-d">' + mestaTekst(g) + knopka + '</div></li>';
    }).join('');
  }

  // ближайшее занятие со свободными местами: сначала именно выбранного уровня, потом для всех уровней
  function blizhajshee() {
    var proverki = [function (x) { return !lv || (x.level && x.level.split(',').indexOf(lv) > -1); }, podhodit];
    for (var p = 0; p < 2; p++) {
      for (var i = 0; i < dni.length; i++) {
        var g = naDen(dni[i]).filter(function (x) { return proverki[p](x) && x.free > 0 && !x.cancelled; })[0];
        if (g) return { i: i, g: g };
      }
    }
    return null;
  }
  function naDenPereiti(i) { den = i; ned = i >= 7 ? 1 : 0; }
  function najti(id) {
    var p = id.split('|');
    return D.items.filter(function (g) { return g.gid === +p[0] && g.date === p[1]; })[0];
  }

  // ---------- неделя списком, тренеры, вопросы, цифры ----------
  function risovatNedelyu() {
    var out = '';
    [1, 2, 3, 4, 5, 6, 0].forEach(function (dw) {
      var gg = D.groups.filter(function (g) { return g.dow === dw; });
      if (!gg.length) return;
      out += '<div><h3>' + DN_FULL[dw] + '</h3><ul>' + gg.map(function (g) {
        return '<li><b>' + vremya(g.time) + '–' + vremya(endT(g.time, g.dur)) + '</b><span>' + esc(g.title) + ', ' + levelText(g.level) + (g.trainer ? ', ' + esc(g.trainer) : '') + '</span></li>';
      }).join('') + '</ul></div>';
    });
    $('#nedelya').innerHTML = out;
    $$('[data-trener]').forEach(function (p) {
      var gg = D.groups.filter(function (g) { return g.trainer === p.dataset.trener; });
      p.textContent = gg.length ? 'Ведёт: ' + gg.map(function (g) { return DN[g.dow] + ' ' + vremya(g.time); }).join(', ') : '';
    });
    var nach = gruppyUrovnya('nach');
    var spis = nach.map(function (g) { return DN[g.dow] + ' ' + vremya(g.time); });
    $('#faq-nach').textContent = spis.length ? ': ' + (spis.length > 1 ? spis.slice(0, -1).join(', ') + ' и ' + spis[spis.length - 1] : spis[0]) : '';
  }

  // ---------- выбранный тариф ----------
  function risovatTarif() {
    $$('.tarif').forEach(function (t) { t.classList.toggle('vybran', !!tarif && t.dataset.t === tarif); });
    var el = $('#vybor-tarif');
    if (!tarif) { el.hidden = true; return; }
    el.hidden = false;
    el.innerHTML = '<span><b>' + TARIFY[tarif].imya + '.</b> ' + (tarif === 'razovoe' ? 'Выберите занятие ниже.' : tarif === 'razovoe15' ? 'Выберите занятие 1,5 часа ниже (СФП + Pole sport).' : 'Выберите первое занятие ниже, абонемент оформят в студии.') + '</span>' +
      '<button type="button" class="ssylka" data-tarif-sbros>Изменить</button>';
  }
  function postavitOplatu() {
    var r = document.querySelector('input[name=oplata][value=' + (!tarif || tarif === 'razovoe15' ? 'razovoe' : tarif) + ']');
    if (r && !r.disabled) r.checked = true;
  }

  // ---------- выбранное занятие в форме ----------
  var imyaEl = $('#imya'), telEl = $('#tel');
  function risovatVybor() {
    if (!vybor) return;
    var g = najti(vybor.gid + '|' + vybor.date) || vybor;
    $('#vybrano').innerHTML = '<b>' + dataLong(g.date) + ', ' + vremya(g.time) + '–' + vremya(g.end) + '</b><span>' + esc(g.title) + ' · ' + levelText(g.level) +
      (g.trainer ? ' · ' + esc(g.trainer) : '') + ' · ' + (g.free ? 'свободно ' + g.free + ' ' + mest(g.free) : 'мест нет, лист ожидания') + '</span>';
    $('#go').textContent = g.free ? 'Записаться' : 'Встать в лист ожидания';
    $('#cena-raz').textContent = rub(g.price) + ' за ' + dlit(g.dur) + ', оплата за 24 часа до занятия';
    var bezAbon = !g.abon;
    $$('input[name=oplata]').forEach(function (r) { if (r.value !== 'razovoe') r.disabled = bezAbon; });
    if (bezAbon) document.querySelector('input[name=oplata][value=razovoe]').checked = true;
    $('#abon-prim').textContent = bezAbon ? 'на занятия 1,5 часа абонемент не действует' : 'спишем одно занятие';
    var imya = imyaEl.value.trim();
    $('#puzyr').textContent = 'Здравствуйте' + (imya ? ', ' + imya : '') + '! Напоминаем: завтра, ' + dataKor(g.date) + ', в ' + vremya(g.time) +
      ' занятие ' + g.title + (g.trainer ? ' (тренер ' + g.trainer + ')' : '') + '.\nOlymp Pole, Боровая ул., 116, 3 этаж, кабинет 312.\nНа проходной скажите «На танцы». Могут попросить паспорт, лучше возьмите его с собой.\nС собой топ и шорты. По возможности: средства сцепления, полотенце для протирки пилона, вода.';
  }

  function vseRisovat() { risovatUroven(); risovatDni(); risovatGruppy(); risovatVybor(); }
  function vybratUroven(code) {
    lv = code;
    var b = blizhajshee();
    if (b) naDenPereiti(b.i);
    vseRisovat();
  }
  function k(el) { el.scrollIntoView({ behavior: 'smooth' }); }

  document.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-lv],[data-lv-set],[data-den],[data-ned],[data-id],[data-blizh],[data-tarif],[data-tarif-sbros],[data-okno]');
    if (!t) return;
    if (t.dataset.okno) { otkrytOkno(t.dataset.okno); return; }
    if (t.dataset.tarif) { tarif = t.dataset.tarif; risovatTarif(); postavitOplatu(); k($('#raspisanie')); return; }
    if (t.hasAttribute('data-tarif-sbros')) { tarif = null; risovatTarif(); k($('#ceny')); return; }
    if (!D) return;
    if (t.dataset.lv) { vybratUroven(t.dataset.lv === lv ? '' : t.dataset.lv); }
    else if (t.hasAttribute('data-lv-set')) vybratUroven(t.dataset.lvSet);
    else if (t.dataset.ned) { ned = +t.dataset.ned; den = ned * 7; var bb = null; for (var i = den; i < den + 7; i++) { if (naDen(dni[i]).some(podhodit)) { bb = i; break; } } if (bb !== null) den = bb; risovatDni(); risovatGruppy(); }
    else if (t.dataset.den) { den = +t.dataset.den; risovatDni(); risovatGruppy(); }
    else if (t.hasAttribute('data-blizh')) { var b = blizhajshee(); if (b) { naDenPereiti(b.i); risovatDni(); risovatGruppy(); } }
    else if (t.dataset.id) {
      vybor = najti(t.dataset.id);
      postavitOplatu();
      risovatGruppy(); risovatVybor(); pokazatFormu();
      k($('#zapis'));
      setTimeout(function () { imyaEl.focus({ preventScroll: true }); }, 600);
    }
  });

  // ---------- отправка записи ----------
  function oshibka(pole, id, est) { pole.setAttribute('aria-invalid', est); $(id).hidden = !est; }
  imyaEl.addEventListener('input', function () { if (imyaEl.value.trim()) oshibka(imyaEl, '#o-imya', false); risovatVybor(); });
  telEl.addEventListener('input', function () { if (telOk(telEl.value)) oshibka(telEl, '#o-tel', false); });
  function soobshenie(id, txt) { var e = $(id); e.textContent = txt || ''; e.hidden = !txt; }

  var idet = false;
  $('#forma').addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (idet) return;
    soobshenie('#o-otpr', '');
    var okImya = !!imyaEl.value.trim(), okTel = telOk(telEl.value);
    oshibka(imyaEl, '#o-imya', !okImya); oshibka(telEl, '#o-tel', !okTel);
    if (!okImya) { imyaEl.focus(); return; }
    if (!okTel) { telEl.focus(); return; }
    var sogl = $('#soglasie'); $('#o-soglasie').hidden = sogl.checked;
    if (!sogl.checked) { sogl.focus(); return; }
    if (!vybor) { soobshenie('#o-otpr', 'Сначала выберите занятие в расписании.'); k($('#raspisanie')); return; }
    var g = vybor;
    var oplata = (document.querySelector('input[name=oplata]:checked') || {}).value || 'razovoe';
    idet = true; $('#go').disabled = true; $('#go').textContent = 'Отправляем…';
    var kratko = dataLong(g.date) + ', ' + vremya(g.time) + ', ' + g.title + (g.trainer ? ' (' + g.trainer + ')' : '');
    var zapasnym = false;
    function svobodna() { idet = false; $('#go').disabled = false; risovatVybor(); }
    Z.otpravit('/zapis', { gid: g.gid, date: g.date, name: imyaEl.value.trim(), phone: telEl.value.trim(), oplata: oplata, site: $('#site').value },
      kratko, Date.parse(g.date + 'T' + g.time + ':00+03:00'), function (chto, res) {
        if (chto === 'medlenno') {
          $('#go').textContent = 'Связь медленная, пробуем ещё…';
          setTimeout(function () { if (idet && !zapasnym) { soobshenie('#o-otpr', ' '); $('#o-otpr').innerHTML = 'Не хочется ждать: ' + KONTAKTY + '.'; } }, 1500);
          return;
        }
        if (chto === 'net') {
          soobshenie('#o-otpr', ' ');
          $('#o-otpr').innerHTML = 'Связи со студией сейчас нет. Чтобы место точно осталось за вами, ' + KONTAKTY + '.' + (Z.doshlem ? ' Заявку мы сохранили в этом браузере и отправим сами, когда связь появится. <button type="button" class="ssylka" id="ne-slat">Не отправлять</button>' : '');
          if (Z.doshlem) $('#ne-slat').addEventListener('click', function () { Z.zabyt(); soobshenie('#o-otpr', 'Хорошо, не отправим.'); });
          svobodna(); return;
        }
        if (chto === 'prinyato') {
          zapasnym = true;
          kartochka(res.zaderzhka ? 'Заявка сохранена' : 'Записали', kratko + '. ' + (res.zaderzhka
            ? 'Связь со студией с перебоями, она увидит заявку позже. Чтобы не ждать, ' + KONTAKTY + '.'
            : 'Проверяем место, ответ появится здесь в течение минуты. Страницу можно закрыть: если место успели занять, студия напишет сама.'));
          svobodna(); return;
        }
        if (chto === 'dolgo') { kartochka('Заявка сохранена', kratko + '. Студия пока не подтвердила место. Чтобы не ждать, ' + KONTAKTY + '.'); return; }
        svobodna();
        var j = res.j;
        if (zapasnym && !(res.s === 200 && j.ok)) {
          kartochka('Записаться не получилось', kratko + '. Занятие уже началось или его отменили. Студия видит вашу заявку и напишет, а можно сразу выбрать другое время.');
          zagruzit(vseRisovat); return;
        }
        if (res.s === 200 && j.ok) {
          soobshenie('#o-otpr', '');
          var wait = j.status === 'wait';
          $('#gotovo-zag').textContent = j.dup ? 'Вы уже записаны' : wait ? 'Вы в листе ожидания' : 'Вы записаны';
          $('#itog').textContent = dataLong(g.date) + ', ' + vremya(g.time) + ', ' + g.title + (g.trainer ? ' (' + g.trainer + ')' : '') + '. ' +
            (TARIFY[oplata] && oplata !== 'razovoe' ? 'Оплата: ' + TARIFY[oplata].kratko + '. ' : '') +
            (wait ? (zapasnym ? 'Последнее место заняли, пока заявка шла. ' : '') + 'Если место освободится, студия напишет.' : 'Студия уже получила запись. Адрес: Боровая ул., 116, 3 этаж, кабинет 312.');
          var tk = $('#tg-knopka');
          if (j.tg) { tk.href = j.tg; tk.hidden = false; $('#tg-prim').hidden = false; } else { tk.hidden = true; $('#tg-prim').hidden = true; }
          $('#forma').hidden = true; $('#gotovo').hidden = false;
          document.body.classList.add('zapisan'); lipkaya();
          zagruzit(function () { risovatDni(); risovatGruppy(); });
        } else if (j.error === 'slot') {
          soobshenie('#o-otpr', 'Это занятие уже недоступно: оно началось или отменено. Выберите другое.');
          vybor = null; zagruzit(vseRisovat);
        } else if (j.error === 'limit') {
          soobshenie('#o-otpr', 'Слишком много записей с этого устройства. Попробуйте через час или напишите студии.');
        } else {
          soobshenie('#o-otpr', 'Проверьте имя и телефон и попробуйте ещё раз.');
        }
      });
  });
  function kartochka(zag, html) {
    $('#gotovo-zag').textContent = zag; $('#itog').innerHTML = html;
    $('#tg-knopka').hidden = true; $('#tg-prim').hidden = true; $('#forma').hidden = true; $('#gotovo').hidden = false;
    soobshenie('#o-otpr', '');
    document.body.classList.add('zapisan'); lipkaya();
  }
  // Заявка, которую страница дослала сама (связь вернулась, человек открыл сайт снова): полоса внизу экрана
  function doshlo(z, chto, res) {
    var el = $('#doshlo'), j = (res && res.j) || {}, ok = chto === 'gotovo' && res.s === 200;
    if (!el) { el = document.createElement('div'); el.id = 'doshlo'; el.setAttribute('role', 'status'); el.style.cssText = 'position:fixed;left:16px;right:16px;bottom:16px;z-index:60;max-width:560px;margin:auto;padding:16px;background:var(--surface2);color:var(--ink);border:1px solid var(--gold);border-radius:var(--r)'; document.body.appendChild(el); }
    el.innerHTML = '<b>' + esc(z.opis || 'Ваша заявка') + '</b><br>' + (chto === 'prinyato' ? 'Заявка отправлена, проверяем место.'
      : z.put === '/perso' ? (ok ? 'Студия получила заявку и напишет.' : 'Отправить не получилось, ' + KONTAKTY + '.')
      : ok && j.status === 'wait' ? 'Место успели занять, вы в листе ожидания. Освободится, студия напишет.'
      : ok ? 'Вы записаны.' : 'Записаться не получилось: занятие началось или его отменили. Выберите, пожалуйста, другое.') +
      ' <button type="button" class="ssylka">Понятно</button>';
    el.querySelector('button').addEventListener('click', function () { el.remove(); });
  }
  function pokazatFormu() { $('#forma').hidden = false; $('#gotovo').hidden = true; document.body.classList.remove('zapisan'); lipkaya(); }
  $('#snova').addEventListener('click', function () { pokazatFormu(); vybor = null; $('#vybrano').innerHTML = '<b>Занятие не выбрано</b><span>Выберите его в расписании выше</span>'; k($('#raspisanie')); });

  // ---------- окно: персональное занятие или «мой абонемент» ----------
  var okno = $('#okno'), oknoOtkuda = null, zayavka = 'perso';
  function otkrytOkno(chto) {
    oknoOtkuda = document.activeElement;
    var forma = chto === 'perso' || chto === 'arenda';
    if (forma) {
      zayavka = chto;
      $$('#o-perso [data-dlya]').forEach(function (e) { e.hidden = e.dataset.dlya !== chto; });
      $('#p-msg').placeholder = chto === 'arenda' ? 'Например: суббота 14:00–16:00' : 'Например: будни после 19:00, хочу освоить флаг';
      $('#perso-forma').hidden = false; $('#perso-gotovo').hidden = true; soobshenie('#o-p-otpr', '');
    }
    $('#okno-zag').textContent = chto === 'perso' ? 'Персональное занятие' : chto === 'arenda' ? 'Аренда зала' : 'Мой абонемент';
    $('#o-perso').hidden = !forma; $('#o-abon').hidden = chto !== 'abon';
    okno.hidden = false; document.body.classList.add('okno-otkryto');
    setTimeout(function () { var f = okno.querySelector('#o-' + (forma ? 'perso' : chto) + ' input:not([tabindex])'); if (f) f.focus(); }, 50);
  }
  function zakrytOkno() { okno.hidden = true; document.body.classList.remove('okno-otkryto'); if (oknoOtkuda) oknoOtkuda.focus(); }
  $('#okno-x').addEventListener('click', zakrytOkno);
  okno.addEventListener('click', function (e) { if (e.target === okno) zakrytOkno(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !okno.hidden) zakrytOkno(); });

  ['soglasie', 'p-soglasie'].forEach(function (id) { $('#' + id).addEventListener('change', function () { if (this.checked) $('#o-' + id).hidden = true; }); });
  var idetP = false;
  $('#perso-forma').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var im = $('#p-imya'), tl = $('#p-tel');
    var a = !!im.value.trim(), b = telOk(tl.value);
    oshibka(im, '#o-p-imya', !a); oshibka(tl, '#o-p-tel', !b);
    if (!a) { im.focus(); return; } if (!b) { tl.focus(); return; }
    var ps = $('#p-soglasie'); $('#o-p-soglasie').hidden = ps.checked;
    if (!ps.checked) { ps.focus(); return; }
    soobshenie('#o-p-otpr', '');
    if (idetP) return; idetP = true;
    Z.otpravit('/perso', { name: im.value.trim(), phone: tl.value.trim(), msg: $('#p-msg').value.trim(), tip: zayavka, site: $('#p-site').value },
      zayavka === 'arenda' ? 'Аренда зала' : 'Персональное занятие', 0, function (chto, res) {
        if (chto === 'medlenno') { soobshenie('#o-p-otpr', 'Связь медленная, пробуем ещё…'); return; }
        idetP = false;
        if (chto === 'net') { soobshenie('#o-p-otpr', ' '); $('#o-p-otpr').innerHTML = 'Связи со студией сейчас нет, ' + KONTAKTY + '.' + (Z.doshlem ? ' Заявку мы сохранили и отправим сами, когда связь появится.' : ''); return; }
        if (chto === 'prinyato' || (chto === 'gotovo' && res.s === 200)) { soobshenie('#o-p-otpr', ''); $('#perso-forma').hidden = true; $('#perso-gotovo').hidden = false; return; }
        if (chto === 'gotovo') soobshenie('#o-p-otpr', res.s === 429 ? 'Заявка уже отправлена, студия свяжется с вами.' : 'Проверьте имя и телефон и попробуйте ещё раз.');
      });
  });

  $('#abon-forma').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var nomer = $('#a-nomer').value.replace(/\D/g, ''), tel = $('#a-tel').value;
    var itog = $('#abon-itog');
    if (!nomer || !telOk(tel)) { soobshenie('#o-a-otpr', 'Нужны номер абонемента и телефон из 11 цифр.'); return; }
    soobshenie('#o-a-otpr', '');
    Z.zapros(API + '/abonement', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ nomer: +nomer, phone: tel }) }, 12000)
      .then(function (res) {
        if (res.s !== 200 && res.s !== 404 && res.s !== 400) throw 0;  // сбой на сервере: не говорим «не нашли»
        if (res.s !== 200) { itog.hidden = true; soobshenie('#o-a-otpr', 'Не нашли абонемент с таким номером и телефоном. Проверьте или спросите тренера.'); return; }
        var a = res.j, tochki = '';
        for (var i = 0; i < a.total; i++) tochki += '<i' + (i < a.used ? ' class="z"' : '') + '></i>';
        var istek = a.until && a.until < (D ? D.today : '');
        itog.innerHTML = '<b>' + esc(a.name) + ', абонемент №' + a.nomer + '</b><div class="tochki" aria-label="Отмечено ' + a.used + ' из ' + a.total + '">' + tochki + '</div>' +
          '<p>Осталось ' + a.left + ' из ' + a.total + (a.nachat_do ? ' · 30 дней начнутся с первого занятия, не позже ' + dataKor(a.nachat_do) : a.until ? ' · ' + (istek ? 'срок закончился ' : 'действует до ') + dataKor(a.until) : '') + (a.spravki ? ' · с заморозкой по датам' : '') + (a.zam_dni ? ' · с заморозкой на ' + a.zam_dni + ' ' + (a.zam_dni === 1 ? 'день' : a.zam_dni < 5 ? 'дня' : 'дней') : '') + (a.closed ? ' · закрыт' : '') + '</p>' +
          (a.dates.length ? '<p>Отмечены: ' + a.dates.map(dataKor).join(', ') + '</p>' : '<p>Посещений пока нет.</p>');
        itog.hidden = false;
      })
      .catch(function () { soobshenie('#o-a-otpr', ' '); $('#o-a-otpr').innerHTML = 'Проверка сейчас не открывается. Спросите тренера, ' + KONTAKTY + '.'; });
  });

  // ---------- кнопка внизу телефона: видна между первым экраном и записью ----------
  var lip = $('#lipkaya'), vidHero = true, vidZap = false, vidRasp = false;
  function lipkaya() { lip.classList.toggle('vidno', !vidHero && !vidZap && !vidRasp && !document.body.classList.contains('zapisan')); }
  if ('IntersectionObserver' in window) {
    var heroKn = $('.hero-knopki'), zap = $('#zapis'), rasp = $('#raspisanie');
    var io2 = new IntersectionObserver(function (es) {
      es.forEach(function (x) {
        if (x.target === heroKn) vidHero = x.isIntersecting;
        else if (x.target === zap) vidZap = x.isIntersecting;
        else vidRasp = x.isIntersecting;
      });
      lipkaya();
    });
    io2.observe(heroKn); io2.observe(zap); io2.observe(rasp);
    // карта грузится, только когда до неё доскроллили
    var karta = $('#karta');
    var io3 = new IntersectionObserver(function (es) {
      if (es[0].isIntersecting) { karta.src = karta.dataset.src; io3.disconnect(); }
    }, { rootMargin: '400px' });
    // ?nokarta — без карты (скриншоты-проверки: живая карта не даёт снимку закончиться)
    if (location.search.indexOf('nokarta') < 0) io3.observe(karta);
  } else {
    $('#karta').src = $('#karta').dataset.src;
  }

  // ---------- старт ----------
  zagruzit(function () {
    // Может прийти дважды: сначала снимок, потом свежее от Cloudflare. Выбранный человеком день не трогаем
    var pervyj = !dni.length; dni = [];
    for (var i = 0; i < 14; i++) dni.push(addDays(D.today, i));
    var b = blizhajshee();
    if (b && pervyj) naDenPereiti(b.i);
    risovatNedelyu();
    vseRisovat();
  });
  risovatUroven();
  Z.sledit();
})();
