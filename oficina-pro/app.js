(function () {
  'use strict';

  var STORAGE_KEY = 'oficina_pro_v1';
  var ACTIVE_MEC_KEY = 'oficina_pro_active_mec';

  var FORMAS_PGTO_COMUNS = ['PIX / Dinheiro (À vista)', 'PIX / Cartão até 6x', 'Cartão de Crédito até 12x', 'Cartão de Débito', 'Transferência / Boleto', 'A combinar'];
  var PRAZOS_EXEC_COMUNS = ['Mesmo dia', '1 dia útil', '2 dias úteis', '3 a 5 dias úteis', 'Sob consulta'];
  var GARANTIAS_COMUNS = ['90 dias (3 meses)', '6 meses', '12 meses', '30 dias', 'Conforme fabricante'];
  var VALIDADES_COMUNS = ['7 dias', '15 dias', '30 dias'];

  // ==================== UTILITÁRIOS ====================
  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtMoney(v) {
    var n = Number(v) || 0;
    return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function toLocalInputValue(dateObj) {
    var d = dateObj instanceof Date ? dateObj : new Date(dateObj);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + 'T' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function fmtDateTime(isoOrLocal) {
    if (!isoOrLocal) return '-';
    var d = new Date(isoOrLocal);
    if (isNaN(d.getTime())) return String(isoOrLocal);
    return pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function fmtDate(iso) {
    if (!iso) return '-';
    var parts = String(iso).split('T')[0].split('-');
    if (parts.length === 3) return parts[2] + '/' + parts[1] + '/' + parts[0];
    return iso;
  }

  function formatWhatsAppUrl(phone) {
    var digits = String(phone || '').replace(/\D/g, '');
    if (!digits) return '';
    if (digits.length === 10 || digits.length === 11) {
      digits = '55' + digits;
    }
    return 'https://web.whatsapp.com/send?phone=' + digits;
  }

  function renderWhatsAppLinkHTML(phone) {
    var url = formatWhatsAppUrl(phone);
    if (!url) return '';
    return ' <a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer" class="whatsapp-btn" title="Abrir conversa no WhatsApp Web" aria-label="Abrir conversa no WhatsApp Web">' +
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.6 5.96L0 24l6.3-1.65a11.86 11.86 0 0 0 5.75 1.47h.01c6.56 0 11.9-5.34 11.9-11.9 0-3.18-1.24-6.17-3.44-8.44zm-8.46 18.33h-.01a9.9 9.9 0 0 1-5.04-1.38l-.36-.21-3.74.98 1-3.65-.23-.37a9.86 9.86 0 0 1-1.51-5.28c0-5.46 4.44-9.9 9.9-9.9 2.64 0 5.12 1.03 6.99 2.9a9.82 9.82 0 0 1 2.9 7c0 5.46-4.44 9.91-9.9 9.91zm5.43-7.42c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.06 2.87 1.21 3.07.15.2 2.09 3.19 5.06 4.47.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35z"/></svg>' +
    '</a>';
  }

  function calcDurationText(startIso, endIso) {
    if (!startIso) return '-';
    var start = new Date(startIso).getTime();
    var end = endIso ? new Date(endIso).getTime() : Date.now();
    if (isNaN(start) || isNaN(end)) return '-';
    var diffSec = Math.max(0, Math.floor((end - start) / 1000));
    var days = Math.floor(diffSec / 86400);
    var hours = Math.floor((diffSec % 86400) / 3600);
    var mins = Math.floor((diffSec % 3600) / 60);
    var secs = diffSec % 60;
    if (days > 0) {
      return days + 'd ' + pad2(hours) + 'h ' + pad2(mins) + 'min';
    }
    return pad2(hours) + 'h ' + pad2(mins) + 'min ' + pad2(secs) + 's';
  }

  function getSLAStatus(previsaoIso, isDone) {
    if (isDone) return { label: 'Entregue', cls: 'badge-green', cardCls: 'ontime' };
    if (!previsaoIso) return { label: 'Sem previsão', cls: 'badge-slate', cardCls: 'ontime' };
    var prev = new Date(previsaoIso).getTime();
    var now = Date.now();
    if (isNaN(prev)) return { label: 'Sem previsão', cls: 'badge-slate', cardCls: 'ontime' };
    var diffMin = (prev - now) / 60000;
    if (diffMin < 0) return { label: 'Atrasado', cls: 'badge-red', cardCls: 'overdue' };
    if (diffMin <= 120) return { label: 'Entrega próxima', cls: 'badge-amber', cardCls: 'soon' };
    return { label: 'No prazo', cls: 'badge-green', cardCls: 'ontime' };
  }

  function showToast(msg, type) {
    var c = document.getElementById('toastContainer');
    var el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    el.textContent = msg;
    c.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 3400);
  }


  // ==================== SEGURANÇA DO MODO EMPRESA (PIN) ====================
  var PIN_FAIL_KEY = 'oficina_pro_pin_fail';
  var PIN_MAX_TRIES = 5;
  var AUTO_LOCK_MS = 5 * 60 * 1000;
  var BACKUP_ALERT_DAYS = 7;

  function sha256Hex(msg) {
    function rotr(n, x) { return (x >>> n) | (x << (32 - n)); }
    var K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var bytes = unescape(encodeURIComponent(String(msg)));
    var l = bytes.length;
    var words = [];
    for (var i = 0; i < l; i++) words[i >> 2] |= bytes.charCodeAt(i) << (24 - (i % 4) * 8);
    words[l >> 2] |= 0x80 << (24 - (l % 4) * 8);
    words[(((l + 8) >> 6) << 4) + 15] = l * 8;
    for (var j = 0; j < words.length; j += 16) {
      var w = new Array(64);
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (var t = 0; t < 64; t++) {
        if (t < 16) w[t] = words[j + t] | 0;
        else {
          var s0 = rotr(7, w[t - 15]) ^ rotr(18, w[t - 15]) ^ (w[t - 15] >>> 3);
          var s1 = rotr(17, w[t - 2]) ^ rotr(19, w[t - 2]) ^ (w[t - 2] >>> 10);
          w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
        }
        var S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
        var ch = (e & f) ^ (~e & g);
        var t1 = (h + S1 + ch + K[t] + w[t]) | 0;
        var S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map(function (x) { return ('00000000' + (x >>> 0).toString(16)).slice(-8); }).join('');
  }

  function randomSalt() {
    try {
      var arr = new Uint8Array(12);
      window.crypto.getRandomValues(arr);
      return Array.prototype.map.call(arr, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    } catch (e) {
      return uid('salt');
    }
  }

  // Deriva o hash com muitas iterações para dificultar tentativa-e-erro direta no localStorage
  function hashPin(pin, salt) {
    var h = String(salt) + '|' + String(pin);
    for (var i = 0; i < 2000; i++) h = sha256Hex(h + '|' + salt);
    return h;
  }

  function setOficinaPin(oficina, pin, isDefault) {
    oficina.pinSalt = randomSalt();
    oficina.pinHash = hashPin(pin, oficina.pinSalt);
    oficina.pinPadrao = !!isDefault;
    delete oficina.pinEmpresa;
  }

  function verifyPin(oficina, pin) {
    if (!oficina || !oficina.pinHash || !oficina.pinSalt) return false;
    return hashPin(pin, oficina.pinSalt) === oficina.pinHash;
  }

  // Migra PIN em texto puro (versões antigas / backups antigos) para hash
  function ensureSecureOficina(st) {
    if (!st.oficina) st.oficina = {};
    var o = st.oficina;
    if (!o.pinHash || !o.pinSalt) {
      var legacy = String(o.pinEmpresa || '1234');
      setOficinaPin(o, legacy, legacy === '1234');
    } else if (o.pinEmpresa !== undefined) {
      delete o.pinEmpresa;
    }
    if (!st.meta || typeof st.meta !== 'object') st.meta = { lastBackupAt: '' };
    if (st.meta.lastBackupAt === undefined) st.meta.lastBackupAt = '';
    return st;
  }

  function readPinFail() {
    try { return JSON.parse(localStorage.getItem(PIN_FAIL_KEY) || '{}') || {}; } catch (e) { return {}; }
  }
  function writePinFail(obj) {
    try {
      if (!obj || (!obj.count && !obj.until)) localStorage.removeItem(PIN_FAIL_KEY);
      else localStorage.setItem(PIN_FAIL_KEY, JSON.stringify(obj));
    } catch (e) { /* ignore */ }
  }
  function pinLockRemainingSec() {
    var f = readPinFail();
    if (f.until && f.until > Date.now()) return Math.ceil((f.until - Date.now()) / 1000);
    return 0;
  }
  function registerPinFailure() {
    var f = readPinFail();
    f.count = (f.count || 0) + 1;
    if (f.count % PIN_MAX_TRIES === 0) {
      var rounds = f.count / PIN_MAX_TRIES;
      f.until = Date.now() + Math.min(30 * 60, 30 * Math.pow(2, rounds - 1)) * 1000;
    }
    writePinFail(f);
    return f;
  }

  function teamCountText() {
    var n = state.equipe.length;
    return n + (n === 1 ? ' mecânico' : ' mecânicos');
  }

  // ==================== ESTADO & DADOS INICIAIS ====================
  function createSeedState() {
    return ensureSecureOficina(buildSeedState());
  }

  function buildSeedState() {
    var now = Date.now();
    var hAgo3 = new Date(now - 3 * 3600 * 1000 - 22 * 60 * 1000);
    var hAgo1 = new Date(now - 1 * 3600 * 1000 - 10 * 60 * 1000);
    var hAgo26 = new Date(now - 26 * 3600 * 1000);
    var in3h = new Date(now + 3 * 3600 * 1000);
    var in50m = new Date(now + 50 * 60 * 1000);
    var past2h = new Date(now - 2 * 3600 * 1000);
    var todayStr = new Date(now).toISOString().slice(0, 10);
    var tomorrowStr = new Date(now + 86400000).toISOString().slice(0, 10);

    return {
      oficina: {
        nome: 'Elite Car',
        cnpj: '12.345.678/0001-90',
        telefone: '(11) 99450-1122',
        endereco: 'Rua Alfredo Pujol, 545 — Santana, São Paulo - SP',
        operador: 'Equipe Elite Car'
      },
      meta: { lastBackupAt: '' },
      equipe: [
        { id: 'mec_1', nome: 'Rafael Oliveira', cargo: 'Mecânico 1 — Motor, Injeção & Revisão', telefone: '(11) 98811-2200', ativo: true },
        { id: 'mec_2', nome: 'Lucas Ferreira', cargo: 'Mecânico 2 — Suspensão, Freios & Elétrica', telefone: '(11) 98822-3300', ativo: true }
      ],
      clientes: [
        {
          id: 'cli_1',
          mecanicoId: 'mec_1',
          nome: 'Mariana Souza',
          telefone: '(11) 99463-3558',
          email: 'mariana.souza@email.com',
          documento: '345.678.910-11',
          endereco: 'R. Alfredo Pujol, 545 - Santana',
          criadoEm: '2026-03-31 09:15',
          observacoes: 'Prefere contato por WhatsApp.'
        },
        {
          id: 'cli_2',
          mecanicoId: 'mec_1',
          nome: 'Roberto Almeida',
          telefone: '(11) 99120-4488',
          email: 'roberto.almeida@empresa.com',
          documento: '221.445.889-00',
          endereco: 'Av. Braz Leme, 1200',
          criadoEm: '2026-06-14 14:20',
          observacoes: 'Cliente frotista (2 veículos).'
        },
        {
          id: 'cli_3',
          mecanicoId: 'mec_2',
          nome: 'Fernanda Lima',
          telefone: '(11) 98774-9012',
          email: 'fernanda.lima@email.com',
          documento: '412.900.123-55',
          endereco: 'Rua Voluntários da Pátria, 2100',
          criadoEm: '2026-09-05 11:00',
          observacoes: ''
        }
      ],
      veiculos: [
        { id: 'vei_1', clienteId: 'cli_1', mecanicoId: 'mec_1', placa: 'BRA2E19', marca: 'Honda', modelo: 'Civic EXL 2.0', ano: '2021', cor: 'Prata', combustivel: 'Flex', km: '54.200', obs: 'Revisões em dia.' },
        { id: 'vei_2', clienteId: 'cli_1', mecanicoId: 'mec_1', placa: 'FGH8J44', marca: 'Hyundai', modelo: 'HB20 1.0 Turbo', ano: '2023', cor: 'Branco', combustivel: 'Flex', km: '21.800', obs: '' },
        { id: 'vei_3', clienteId: 'cli_2', mecanicoId: 'mec_1', placa: 'KLM4P90', marca: 'Toyota', modelo: 'Hilux SRV 2.8', ano: '2020', cor: 'Preto', combustivel: 'Diesel', km: '98.500', obs: 'Uso em estrada.' },
        { id: 'vei_4', clienteId: 'cli_3', mecanicoId: 'mec_2', placa: 'QRS7T12', marca: 'Volkswagen', modelo: 'T-Cross Highline', ano: '2022', cor: 'Azul', combustivel: 'Flex', km: '38.400', obs: '' }
      ],
      agendamentos: [
        {
          id: 'ag_1',
          clienteId: 'cli_1',
          veiculoId: 'vei_2',
          data: todayStr,
          hora: '16:30',
          servico: 'Revisão 20.000 km + Troca de óleo e filtros',
          mecanicoId: 'mec_1',
          previsaoHoras: 3,
          status: 'Confirmado',
          obs: 'Cliente trará manual para carimbo.'
        },
        {
          id: 'ag_2',
          clienteId: 'cli_3',
          veiculoId: 'vei_4',
          data: tomorrowStr,
          hora: '09:00',
          servico: 'Barulho na suspensão dianteira e alinhamento',
          mecanicoId: 'mec_2',
          previsaoHoras: 4,
          status: 'Agendado',
          obs: ''
        }
      ],
      patio: [
        {
          id: 'pat_1',
          clienteId: 'cli_1',
          veiculoId: 'vei_1',
          osId: 'os_1',
          mecanicoId: 'mec_2',
          horarioChegada: toLocalInputValue(hAgo3),
          previsaoEntrega: toLocalInputValue(in50m),
          horarioSaida: '',
          etapa: 'Em execução',
          observacoes: 'Aguardando torque final das pinças de freio.'
        },
        {
          id: 'pat_2',
          clienteId: 'cli_2',
          veiculoId: 'vei_3',
          osId: 'os_2',
          mecanicoId: 'mec_1',
          horarioChegada: toLocalInputValue(hAgo26),
          previsaoEntrega: toLocalInputValue(past2h),
          horarioSaida: '',
          etapa: 'Aguardando peça',
          observacoes: 'Bico injetor #3 em teste na bancada.'
        },
        {
          id: 'pat_3',
          clienteId: 'cli_3',
          veiculoId: 'vei_4',
          osId: 'os_3',
          mecanicoId: 'mec_2',
          horarioChegada: toLocalInputValue(hAgo1),
          previsaoEntrega: toLocalInputValue(in3h),
          horarioSaida: '',
          etapa: 'Aguardando diagnóstico',
          observacoes: 'Scanner conectado.'
        }
      ],
      modelosOrcamento: [],
      orcamentos: [
        {
          id: 'orc_1',
          codigo: 'ORC-0001',
          clienteId: 'cli_1',
          veiculoId: 'vei_2',
          mecanicoId: 'mec_1',
          data: todayStr,
          validade: '15 dias',
          formaPagamento: 'PIX / Cartão até 6x',
          prazoExecucao: 'Mesmo dia',
          garantia: '90 dias (3 meses)',
          desconto: 0,
          status: 'Enviado',
          problema: 'Revisão periódica de 20.000 km e leve trepidação em marcha lenta.',
          diagnostico: 'Óleo próximo do vencimento, filtro de ar saturado e velas com desgaste inicial.',
          solucao: 'Troca de óleo sintético 5W30, filtros de óleo/ar/combustível e jogo de velas Iridium.',
          itens: [
            { tipo: 'Peça', descricao: 'Óleo Sintético 5W30 + Kit Filtros', qtd: 1, valorUnit: 390, custoUnit: 230 },
            { tipo: 'Peça', descricao: 'Jogo de Velas Iridium', qtd: 1, valorUnit: 460, custoUnit: 390 },
            { tipo: 'Serviço', descricao: 'Mão de Obra — Revisão 20.000 km', qtd: 1, valorUnit: 330, custoUnit: 0 }
          ],
          valorTotal: 1180.00,
          valorPecas: 620.00,
          outrosCustos: 40.00,
          valorLucro: 520.00,
          obsInternas: 'Peças cotadas na distribuidora Alfa com 12% de desconto à vista.'
        }
      ],
      ordens: [
        {
          id: 'os_1',
          codigo: 'OS-0001',
          clienteId: 'cli_1',
          veiculoId: 'vei_1',
          mecanicoId: 'mec_2',
          auxiliares: 'Bruno Costa',
          status: 'Em Execução',
          horarioChegada: toLocalInputValue(hAgo3),
          previsaoEntrega: toLocalInputValue(in50m),
          horarioSaida: '',
          problema: 'Chiado agudo ao frear e pedal vibrando em descidas.',
          diagnostico: 'Pastilhas dianteiras no limite mínimo e discos empenados com 1,8 mm abaixo da espessura ideal.',
          solucao: 'Substituição do par de discos ventilados dianteiros, jogo de pastilhas cerâmicas e sangria do fluido DOT4.',
          valorTotal: 1450.00,
          valorPecas: 780.00,
          outrosCustos: 50.00,
          valorLucro: 620.00,
          obsInternas: 'Disco TRW adquirido por R$ 490 + pastilha Cobreq R$ 290. Margem excelente.',
          criadoEm: todayStr
        },
        {
          id: 'os_2',
          codigo: 'OS-0002',
          clienteId: 'cli_2',
          veiculoId: 'vei_3',
          mecanicoId: 'mec_1',
          auxiliares: 'Lucas Ferreira',
          status: 'Aguardando Peça',
          horarioChegada: toLocalInputValue(hAgo26),
          previsaoEntrega: toLocalInputValue(past2h),
          horarioSaida: '',
          problema: 'Perda de potência em subidas e luz da injeção acesa.',
          diagnostico: 'Código P0203 no scanner indicando falha no bico injetor do 3º cilindro e filtro de diesel saturado.',
          solucao: 'Limpeza do sistema de alimentação, troca do filtro de combustível e substituição do bico injetor #3.',
          valorTotal: 3250.00,
          valorPecas: 1950.00,
          outrosCustos: 120.00,
          valorLucro: 1180.00,
          obsInternas: 'Aguardando motoboy da autopeças DieselSul com bico original Denso.',
          criadoEm: todayStr
        },
        {
          id: 'os_3',
          codigo: 'OS-0003',
          clienteId: 'cli_3',
          veiculoId: 'vei_4',
          mecanicoId: 'mec_2',
          auxiliares: '',
          status: 'Em Análise',
          horarioChegada: toLocalInputValue(hAgo1),
          previsaoEntrega: toLocalInputValue(in3h),
          horarioSaida: '',
          problema: 'Central multimídia reiniciando e bateria descarregando após 2 dias parado.',
          diagnostico: 'Consumo parasita de 0,48A identificado no módulo de conforto após desligamento.',
          solucao: 'Atualização de chicote/relé auxiliar e recarga lenta monitorada da bateria EFB.',
          valorTotal: 680.00,
          valorPecas: 160.00,
          outrosCustos: 0,
          valorLucro: 520.00,
          obsInternas: 'Testar consumo em repouso por 40 min antes de liberar.',
          criadoEm: todayStr
        }
      ]
    };
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.clientes && parsed.ordens) {
          if (parsed.oficina && parsed.oficina.nome === 'OficinaPro Auto Center') {
            parsed.oficina.nome = 'Elite Car';
            if (parsed.oficina.operador === 'Carlos Mendes') parsed.oficina.operador = 'Equipe Elite Car';
            saveState(parsed);
          }
          if (!Array.isArray(parsed.modelosOrcamento)) parsed.modelosOrcamento = [];
          // Garante equipe de 2 mecânicos caso venha do seed antigo com mec_3 padrão
          if (Array.isArray(parsed.equipe) && parsed.equipe.length === 3 && parsed.equipe[2] && parsed.equipe[2].id === 'mec_3' && parsed.equipe[2].nome === 'Bruno Costa') {
            parsed.equipe = parsed.equipe.slice(0, 2);
            ['agendamentos', 'patio', 'orcamentos', 'ordens', 'clientes', 'veiculos', 'modelosOrcamento'].forEach(function (k) {
              (parsed[k] || []).forEach(function (r) {
                if (r && r.mecanicoId === 'mec_3') r.mecanicoId = 'mec_2';
              });
            });
            saveState(parsed);
          }
          var hadLegacyPin = !(parsed.oficina && parsed.oficina.pinHash);
          ensureSecureOficina(parsed);
          if (hadLegacyPin) saveState(parsed);
          var defaultMecId = (parsed.equipe && parsed.equipe[0]) ? parsed.equipe[0].id : '';
          (parsed.clientes || []).forEach(function (c) {
            if (!c.mecanicoId) c.mecanicoId = c.id === 'cli_3' ? 'mec_2' : defaultMecId;
          });
          (parsed.veiculos || []).forEach(function (v) {
            if (!v.mecanicoId) v.mecanicoId = v.clienteId === 'cli_3' ? 'mec_2' : defaultMecId;
          });
          return parsed;
        }
      }
    } catch (e) { /* ignore */ }
    var seed = createSeedState();
    saveState(seed);
    return seed;
  }

  function saveState(st) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(st || state));
    } catch (e) {
      showToast('Erro ao salvar no navegador (localStorage).', 'error');
    }
  }

  var state = loadState();
  var savedActiveMec = '';
  try { savedActiveMec = localStorage.getItem(ACTIVE_MEC_KEY) || ''; } catch (e) { /* ignore */ }
  var initialMecId = (savedActiveMec === 'ALL' || state.equipe.some(function (m) { return m.id === savedActiveMec; }))
    ? savedActiveMec
    : (state.equipe[0] ? state.equipe[0].id : 'ALL');

  var ui = {
    view: 'dashboard',
    selectedClienteId: null,
    hubTab: 'os',
    activeMecanicoId: initialMecId,
    companyUnlocked: false,
    filterAgendaStatus: 'Todos',
    filterOSStatus: 'Todos',
    filterOrcStatus: 'Todos',
    lastActivity: Date.now(),
    backupAlertDismissed: false
  };

  // ==================== HELPERS DE DOMÍNIO & ESCOPO POR MECÂNICO ====================
  function getCliente(id) {
    return state.clientes.find(function (c) { return c.id === id; }) || null;
  }
  function getVeiculo(id) {
    return state.veiculos.find(function (v) { return v.id === id; }) || null;
  }
  function getMecanico(id) {
    return state.equipe.find(function (m) { return m.id === id; }) || null;
  }

  function isScopedToMechanic() {
    return !!(ui.activeMecanicoId && ui.activeMecanicoId !== 'ALL');
  }

  function defaultMecanicoIdForCreate() {
    if (isScopedToMechanic()) return ui.activeMecanicoId;
    return state.equipe[0] ? state.equipe[0].id : '';
  }

  function belongsToActiveMechanic(rec) {
    if (!isScopedToMechanic()) return true;
    return rec && rec.mecanicoId === ui.activeMecanicoId;
  }

  function scopedOrdens() {
    return state.ordens.filter(belongsToActiveMechanic);
  }
  function scopedOrcamentos() {
    return state.orcamentos.filter(belongsToActiveMechanic);
  }
  function scopedModelosOrcamento() {
    return (state.modelosOrcamento || []).filter(belongsToActiveMechanic);
  }
  function scopedAgendamentos() {
    return state.agendamentos.filter(belongsToActiveMechanic);
  }
  function scopedPatio() {
    return state.patio.filter(belongsToActiveMechanic);
  }
  function scopedClientes() {
    if (!isScopedToMechanic()) return state.clientes;
    var mecId = ui.activeMecanicoId;
    var related = {};
    state.ordens.concat(state.orcamentos, state.agendamentos, state.patio, state.veiculos).forEach(function (r) {
      if (r && r.mecanicoId === mecId && r.clienteId) related[r.clienteId] = true;
    });
    return state.clientes.filter(function (c) { return c.mecanicoId === mecId || related[c.id]; });
  }
  function scopedVeiculos() {
    if (!isScopedToMechanic()) return state.veiculos;
    var mecId = ui.activeMecanicoId;
    var related = {};
    state.ordens.concat(state.orcamentos, state.agendamentos, state.patio).forEach(function (r) {
      if (r && r.mecanicoId === mecId && r.veiculoId) related[r.veiculoId] = true;
    });
    return state.veiculos.filter(function (v) { return v.mecanicoId === mecId || related[v.id]; });
  }

  function nextCode(prefix, list) {
    var maxNum = 0;
    list.forEach(function (item) {
      var m = String(item.codigo || '').match(/(\d+)$/);
      if (m) {
        var n = parseInt(m[1], 10);
        if (n > maxNum) maxNum = n;
      }
    });
    var next = String(maxNum + 1);
    while (next.length < 4) next = '0' + next;
    return prefix + '-' + next;
  }

  function activePatioCount() {
    return scopedPatio().filter(function (p) { return p.etapa !== 'Entregue'; }).length;
  }

  function openOSCount() {
    return scopedOrdens().filter(function (o) { return o.status !== 'Concluída' && o.status !== 'Entregue'; }).length;
  }

  function statusBadge(status) {
    var map = {
      'Agendado': 'badge-blue',
      'Confirmado': 'badge-purple',
      'Chegou / No Pátio': 'badge-cyan',
      'Concluído': 'badge-green',
      'Concluída': 'badge-green',
      'Entregue': 'badge-green',
      'Cancelado': 'badge-red',
      'Recusado': 'badge-red',
      'Rascunho': 'badge-slate',
      'Enviado': 'badge-blue',
      'Aprovado': 'badge-green',
      'Aberta': 'badge-blue',
      'Em Análise': 'badge-purple',
      'Aguardando diagnóstico': 'badge-purple',
      'Em Execução': 'badge-cyan',
      'Em execução': 'badge-cyan',
      'Aguardando Peça': 'badge-amber',
      'Aguardando peça': 'badge-amber',
      'Pronto para entrega': 'badge-green'
    };
    return '<span class="badge ' + (map[status] || 'badge-slate') + '">' + esc(status || '-') + '</span>';
  }

  function setActiveMecanico(mecId) {
    ui.activeMecanicoId = mecId || 'ALL';
    try { localStorage.setItem(ACTIVE_MEC_KEY, ui.activeMecanicoId); } catch (e) { /* ignore */ }
    if (ui.view === 'cliente-hub') {
      var visCli = scopedClientes();
      if (!visCli.some(function (c) { return c.id === ui.selectedClienteId; })) {
        ui.view = 'dashboard';
        ui.selectedClienteId = null;
      }
    }
    render();
    var m = getMecanico(ui.activeMecanicoId);
    showToast(m ? ('Área ativa: ' + m.nome + ' (exibindo apenas registros deste mecânico)') : ('Visão Geral: exibindo ' + teamCountText()), 'success');
  }

  // ==================== CONTROLE DO MODO EMPRESA & ÁREA DO MECÂNICO ====================
  function updateChromeStatus() {
    var unlocked = ui.companyUnlocked;
    var btnTop = document.getElementById('btnCompanyMode');
    var lblTop = document.getElementById('btnCompanyModeLabel');
    var sideBadge = document.getElementById('sidebarAccessBadge');
    var sidePill = document.getElementById('sidebarCompanyPill');
    var sideText = document.getElementById('sidebarCompanyText');

    btnTop.classList.toggle('unlocked', unlocked);
    lblTop.textContent = unlocked ? 'Modo Empresa: Desbloqueado' : 'Modo Empresa: Bloqueado';
    sideBadge.classList.toggle('unlocked', unlocked);
    sideBadge.textContent = unlocked ? 'Modo Empresa (Acesso Total)' : 'Modo Balcão (Restrito)';
    sidePill.classList.toggle('unlocked', unlocked);
    sideText.textContent = unlocked ? 'Peças e Lucro Visíveis' : 'Dados Internos Bloqueados';

    var activeMec = isScopedToMechanic() ? getMecanico(ui.activeMecanicoId) : null;
    var opName = activeMec ? activeMec.nome : (state.oficina.operador || 'Equipe Elite Car');
    var initials = opName.split(/\s+/).slice(0, 2).map(function (w) { return w[0] || ''; }).join('').toUpperCase() || 'EC';

    document.getElementById('sidebarWorkshopName').textContent = state.oficina.nome;
    document.getElementById('sidebarOperatorName').textContent = opName;
    document.getElementById('userAvatar').textContent = initials;
    document.getElementById('topPatioCount').textContent = activePatioCount();
    document.getElementById('navBadgePatio').textContent = activePatioCount();
    document.getElementById('navBadgeOS').textContent = openOSCount();

    // Renderiza seletor lateral e superior dos mecânicos
    var pillsEl = document.getElementById('sidebarMechanicPills');
    if (pillsEl) {
      pillsEl.innerHTML = state.equipe.map(function (m) {
        var countOS = state.ordens.filter(function (o) { return o.mecanicoId === m.id && o.status !== 'Concluída' && o.status !== 'Entregue'; }).length;
        return '<button type="button" class="mechanic-pill-btn ' + (ui.activeMecanicoId === m.id ? 'active' : '') + '" onclick="appActions.selectMecanico(\'' + m.id + '\')"><span>👤 ' + esc(m.nome) + '</span><span style="font-size:10.5px;opacity:0.85;">' + countOS + ' OS</span></button>';
      }).join('') +
      '<button type="button" class="mechanic-pill-btn ' + (ui.activeMecanicoId === 'ALL' ? 'active' : '') + '" onclick="appActions.selectMecanico(\'ALL\')"><span>👥 Todos (' + teamCountText() + ')</span></button>';
    }

    var topSel = document.getElementById('topbarMechanicSelect');
    if (topSel) {
      topSel.innerHTML = state.equipe.map(function (m) {
        return '<option value="' + m.id + '" ' + (ui.activeMecanicoId === m.id ? 'selected' : '') + '>Área: ' + esc(m.nome) + '</option>';
      }).join('') + '<option value="ALL" ' + (ui.activeMecanicoId === 'ALL' ? 'selected' : '') + '>Visão Geral (' + teamCountText() + ')</option>';
    }
  }

  function touchActivity() { ui.lastActivity = Date.now(); }

  function lockCompanyMode(reasonToast) {
    if (!ui.companyUnlocked) return;
    ui.companyUnlocked = false;
    closeModal();
    updateChromeStatus();
    render();
    if (reasonToast) showToast(reasonToast, 'warning');
  }

  function promptUnlockCompany(onSuccess) {
    if (ui.companyUnlocked) {
      if (onSuccess) onSuccess();
      return;
    }
    var html = [
      '<p style="color:#52525b;font-size:13px;margin-bottom:12px;">',
      '  As informações de <strong>Valor das Peças</strong>, <strong>Valor do Lucro</strong>, <strong>Margem</strong>, <strong>PDF da Equipe</strong> e <strong>Backup</strong> são restritas à empresa.',
      '</p>',
      '<form id="formPinUnlock" autocomplete="off">',
      '  <div class="form-field">',
      '    <label>Digite o PIN da Empresa</label>',
      '    <input class="input" type="password" id="pinInput" inputmode="numeric" autocomplete="off" placeholder="PIN..." required />',
      '  </div>',
      '  <div id="pinMsg" role="alert" style="font-size:12.5px;color:#b4141a;min-height:18px;margin-top:8px;"></div>',
      '  <div class="modal-footer">',
      '    <button type="button" class="btn" onclick="closeModal()">Cancelar</button>',
      '    <button type="submit" class="btn btn-primary" id="pinSubmitBtn">Desbloquear Modo Empresa</button>',
      '  </div>',
      '</form>'
    ].join('');
    openModal('Acesso Restrito à Empresa', html);

    var inp = document.getElementById('pinInput');
    var msg = document.getElementById('pinMsg');
    var btn = document.getElementById('pinSubmitBtn');
    var wasLocked = false;

    function refreshLock() {
      var sec = pinLockRemainingSec();
      if (sec > 0) {
        wasLocked = true;
        msg.textContent = 'Muitas tentativas incorretas. Aguarde ' + sec + 's para tentar de novo.';
        inp.disabled = true; btn.disabled = true;
      } else if (wasLocked) {
        wasLocked = false;
        msg.textContent = '';
        inp.disabled = false; btn.disabled = false;
        inp.focus();
      }
      return sec > 0;
    }
    var tick = setInterval(function () {
      if (!document.getElementById('formPinUnlock')) { clearInterval(tick); return; }
      refreshLock();
    }, 1000);
    if (!refreshLock()) setTimeout(function () { if (inp) inp.focus(); }, 50);

    document.getElementById('formPinUnlock').onsubmit = function (e) {
      e.preventDefault();
      if (refreshLock()) return;
      var val = inp.value.trim();
      if (verifyPin(state.oficina, val)) {
        writePinFail({});
        ui.companyUnlocked = true;
        touchActivity();
        clearInterval(tick);
        closeModal();
        updateChromeStatus();
        render();
        showToast('Modo Empresa desbloqueado! Peças e lucro liberados.', 'success');
        if (state.oficina.pinPadrao) {
          openChangePinModal(true, onSuccess);
        } else if (onSuccess) {
          onSuccess();
        }
      } else {
        var f = registerPinFailure();
        inp.value = '';
        if (!refreshLock()) {
          var left = PIN_MAX_TRIES - (f.count % PIN_MAX_TRIES);
          msg.textContent = 'PIN incorreto. ' + left + (left === 1 ? ' tentativa restante' : ' tentativas restantes') + ' antes do bloqueio temporário.';
          inp.focus();
        }
      }
    };
  }

  // forced = true: acabou de entrar com o PIN padrão e precisa definir um novo
  function openChangePinModal(forced, afterCb) {
    var html = [
      forced
        ? '<p style="color:#52525b;font-size:13px;margin-bottom:12px;">Você entrou com o <strong>PIN padrão</strong>. Defina agora um PIN só seu para proteger peças, custos e lucro.</p>'
        : '<p style="color:#52525b;font-size:13px;margin-bottom:12px;">Escolha um novo PIN de 4 a 12 dígitos. Evite datas de aniversário e sequências como 1234 ou 0000.</p>',
      '<form id="formChangePin" autocomplete="off">',
      forced ? '' : '  <div class="form-field"><label>PIN atual</label><input class="input" type="password" id="pinCur" inputmode="numeric" autocomplete="off" required /></div>',
      '  <div class="form-field"><label>Novo PIN</label><input class="input" type="password" id="pinNew" inputmode="numeric" autocomplete="off" minlength="4" maxlength="12" required /></div>',
      '  <div class="form-field"><label>Repita o novo PIN</label><input class="input" type="password" id="pinNew2" inputmode="numeric" autocomplete="off" minlength="4" maxlength="12" required /></div>',
      '  <div id="pinChangeMsg" role="alert" style="font-size:12.5px;color:#b4141a;min-height:18px;margin-top:8px;"></div>',
      '  <div class="modal-footer">',
      '    <button type="button" class="btn" id="pinChangeCancel">' + (forced ? 'Fazer isso depois' : 'Cancelar') + '</button>',
      '    <button type="submit" class="btn btn-primary">Salvar novo PIN</button>',
      '  </div>',
      '</form>'
    ].join('');
    openModal(forced ? 'Defina seu PIN da Empresa' : 'Alterar PIN da Empresa', html);
    setTimeout(function () {
      var first = document.getElementById(forced ? 'pinNew' : 'pinCur');
      if (first) first.focus();
    }, 50);

    document.getElementById('pinChangeCancel').onclick = function () {
      closeModal();
      if (forced && afterCb) afterCb();
    };
    document.getElementById('formChangePin').onsubmit = function (e) {
      e.preventDefault();
      var msg = document.getElementById('pinChangeMsg');
      var np = document.getElementById('pinNew').value.trim();
      var np2 = document.getElementById('pinNew2').value.trim();
      if (!forced) {
        if (pinLockRemainingSec() > 0) { msg.textContent = 'Muitas tentativas incorretas. Aguarde ' + pinLockRemainingSec() + 's.'; return; }
        var cur = document.getElementById('pinCur').value.trim();
        if (!verifyPin(state.oficina, cur)) {
          var f = registerPinFailure();
          msg.textContent = pinLockRemainingSec() > 0 ? 'Muitas tentativas incorretas. Tente novamente em instantes.' : 'PIN atual incorreto.';
          return;
        }
        writePinFail({});
      }
      if (!/^\d{4,12}$/.test(np)) { msg.textContent = 'Use apenas números, de 4 a 12 dígitos.'; return; }
      if (/^(\d)\1+$/.test(np) || np === '1234' || np === '123456' || np === '4321') { msg.textContent = 'Esse PIN é muito previsível. Escolha outro.'; return; }
      if (np !== np2) { msg.textContent = 'Os dois PINs digitados não são iguais.'; return; }
      setOficinaPin(state.oficina, np, false);
      saveState();
      closeModal();
      render();
      showToast('PIN da Empresa atualizado com sucesso!', 'success');
      if (forced && afterCb) afterCb();
    };
  }

  function toggleCompanyMode() {
    if (ui.companyUnlocked) {
      lockCompanyMode('Modo Empresa bloqueado. Peças e lucro ocultados para atendimento ao cliente.');
    } else {
      promptUnlockCompany();
    }
  }

  // ==================== MODAL ENGINE ====================
  function openModal(title, bodyHtml, wide) {
    var backdrop = document.getElementById('modalBackdrop');
    var dialog = document.getElementById('modalDialog');
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').innerHTML = bodyHtml;
    dialog.classList.toggle('wide', !!wide);
    backdrop.classList.remove('hidden');
  }

  function closeModal() {
    document.getElementById('modalBackdrop').classList.add('hidden');
    document.getElementById('modalBody').innerHTML = '';
  }
  window.closeModal = closeModal;

  // ==================== NAVEGAÇÃO ====================
  function setView(viewName, clienteId) {
    ui.view = viewName;
    if (viewName === 'cliente-hub' && clienteId) {
      if (ui.selectedClienteId !== clienteId) ui.hubTab = 'os';
      ui.selectedClienteId = clienteId;
    }
    var navTarget = viewName === 'cliente-hub' ? 'clientes' : viewName;
    document.querySelectorAll('.nav-item, .pill-tab').forEach(function (el) {
      el.classList.toggle('active', el.getAttribute('data-view') === navTarget);
    });
    render();
  }

  // ==================== RENDER: DASHBOARD ====================
  function lastBackupText() {
    var last = state.meta && state.meta.lastBackupAt;
    if (!last || isNaN(new Date(last).getTime())) return 'nenhum backup feito ainda';
    var days = Math.floor((Date.now() - new Date(last).getTime()) / 86400000);
    return fmtDateTime(last) + (days >= 1 ? ' (há ' + days + ' dia' + (days > 1 ? 's' : '') + ')' : ' (hoje)');
  }

  function backupAlertHTML() {
    if (ui.backupAlertDismissed) return '';
    var last = state.meta && state.meta.lastBackupAt;
    var valid = last && !isNaN(new Date(last).getTime());
    var days = valid ? Math.floor((Date.now() - new Date(last).getTime()) / 86400000) : null;
    if (valid && days < BACKUP_ALERT_DAYS) return '';
    var msg = valid
      ? ('Seu último backup foi há <strong>' + days + ' dias</strong>.')
      : 'Você <strong>ainda não fez nenhum backup</strong>.';
    return [
      '<div class="alert-bar dark">',
      '  <span>⚠ ' + msg + ' Os dados ficam só neste navegador e se perdem se o histórico for limpo.</span>',
      '  <span class="filter-group">',
      '    <button class="btn btn-primary btn-sm" onclick="appActions.exportBackup()">Baixar backup agora</button>',
      '    <button class="btn btn-sm" onclick="appActions.dismissBackupAlert()">Lembrar depois</button>',
      '  </span>',
      '</div>'
    ].join('');
  }

  function renderDashboard() {
    var clis = scopedClientes();
    var veis = scopedVeiculos();
    var orcs = scopedOrcamentos();
    var oss = scopedOrdens();
    var ags = scopedAgendamentos();
    var pat = scopedPatio();
    var activeMec = isScopedToMechanic() ? getMecanico(ui.activeMecanicoId) : null;

    var totalClientes = clis.length;
    var totalVeiculos = veis.length;
    var totalOrc = orcs.length;
    var osAbertas = openOSCount();
    var agAbertos = ags.filter(function (a) { return a.status !== 'Concluído' && a.status !== 'Cancelado'; }).length;
    var noPatio = activePatioCount();
    var atrasados = pat.filter(function (p) {
      return p.etapa !== 'Entregue' && getSLAStatus(p.previsaoEntrega, false).label === 'Atrasado';
    }).length;
    var osConcluidas = oss.filter(function (o) { return o.status === 'Concluída' || o.status === 'Entregue'; }).length;

    var faturamentoTotal = oss.reduce(function (acc, o) { return acc + (Number(o.valorTotal) || 0); }, 0);
    var lucroTotal = oss.reduce(function (acc, o) { return acc + (Number(o.valorLucro) || 0); }, 0);

    var patioRows = pat.filter(function (p) { return p.etapa !== 'Entregue'; });

    var html = [
      backupAlertHTML(),
      '<div class="card hub-top-bar">',
      '  <div>',
      '    <div class="eyebrow">HUB OPERACIONAL ' + (activeMec ? ('• ÁREA EXCLUSIVA DE ' + esc(activeMec.nome.toUpperCase())) : ('• VISÃO GERAL (' + teamCountText().toUpperCase() + ')')) + '</div>',
      '    <div class="page-title">' + esc(state.oficina.nome) + (activeMec ? (' — ' + esc(activeMec.nome)) : '') + '</div>',
      '  </div>',
      '  <div class="filter-group">',
      '    <button class="btn" onclick="appActions.openCheckinModal()">+ Registrar Chegada</button>',
      '    <button class="btn" onclick="appActions.openClienteModal()">+ Novo Cliente</button>',
      '    <button class="btn btn-primary" onclick="appActions.openOSModal()">+ Nova Ordem de Serviço</button>',
      '  </div>',
      '</div>',

      '<div class="hero-banner section-gap">',
      '  <div>',
      '    <div class="eyebrow">' + (activeMec ? ('PAINEL DO MECÂNICO: ' + esc(activeMec.cargo)) : 'CENTRAL DA OFICINA ELITE CAR') + '</div>',
      '    <h1 class="hero-title">' + (activeMec ? ('Área de ' + esc(activeMec.nome)) : 'Controle de Pátio, Agenda, Orçamentos e OS') + '</h1>',
      '    <div class="hero-subtitle">' + esc(state.oficina.endereco) + '</div>',
      '    <div class="hero-chips">',
      '      <span class="info-chip">🔧 ' + (activeMec ? ('Exibindo apenas registros de ' + esc(activeMec.nome)) : ('Exibindo registros de ' + teamCountText())) + '</span>',
      '      <span class="info-chip">📞 ' + esc(state.oficina.telefone) + '</span>',
      '      <span class="info-chip">' + (ui.companyUnlocked ? '🔓 Modo Empresa Ativo (Peças & Lucro visíveis)' : '🔒 Modo Balcão (Peças & Lucro ocultos)') + '</span>',
      '    </div>',
      '  </div>',
      '  <div class="hero-actions">',
      '    <button class="btn btn-primary" onclick="appActions.openOSModal()">+ Nova OS</button>',
      '    <button class="btn" onclick="appActions.openOrcamentoModal()">Novo orçamento</button>',
      '    <button class="btn" onclick="appActions.openAgendamentoModal()">Novo agendamento</button>',
      '    <button class="btn" onclick="appActions.openCheckinModal()">Registrar chegada</button>',
      '    <button class="btn" onclick="appActions.openVeiculoModal()">Novo veículo</button>',
      '  </div>',
      '</div>',

      '<div class="kpi-grid">',
      '  <div class="kpi-card" onclick="appActions.go(\'veiculos\')">',
      '    <div class="kpi-icon kpi-blue">🚗</div>',
      '    <div><div class="kpi-label">VEÍCULOS / CLIENTES</div><div class="kpi-value">' + totalVeiculos + ' / ' + totalClientes + '</div><div class="kpi-sub">Nesta área</div></div>',
      '  </div>',
      '  <div class="kpi-card" onclick="appActions.go(\'orcamentos\')">',
      '    <div class="kpi-icon kpi-amber">📄</div>',
      '    <div><div class="kpi-label">ORÇAMENTOS</div><div class="kpi-value">' + totalOrc + '</div><div class="kpi-sub">Prontos para PDF</div></div>',
      '  </div>',
      '  <div class="kpi-card" onclick="appActions.go(\'os\')">',
      '    <div class="kpi-icon kpi-cyan">🔧</div>',
      '    <div><div class="kpi-label">OS ABERTAS</div><div class="kpi-value">' + osAbertas + '</div><div class="kpi-sub">' + osConcluidas + ' concluídas</div></div>',
      '  </div>',
      '  <div class="kpi-card" onclick="appActions.go(\'agenda\')">',
      '    <div class="kpi-icon kpi-purple">📅</div>',
      '    <div><div class="kpi-label">AGENDAMENTOS</div><div class="kpi-value">' + agAbertos + '</div><div class="kpi-sub">Horários ativos</div></div>',
      '  </div>',
      '  <div class="kpi-card" onclick="appActions.go(\'patio\')">',
      '    <div class="kpi-icon kpi-rose">⏱️</div>',
      '    <div><div class="kpi-label">NO PÁTIO AGORA</div><div class="kpi-value">' + noPatio + '</div><div class="kpi-sub">Com cronômetro ao vivo</div></div>',
      '  </div>',
      '  <div class="kpi-card" onclick="appActions.go(\'patio\')">',
      '    <div class="kpi-icon kpi-slate">⚠️</div>',
      '    <div><div class="kpi-label">PREVISÃO ATRASADA</div><div class="kpi-value">' + atrasados + '</div><div class="kpi-sub">Atenção na entrega</div></div>',
      '  </div>',
      '  <div class="kpi-card" onclick="appActions.go(\'os\')">',
      '    <div class="kpi-icon kpi-green">💰</div>',
      '    <div><div class="kpi-label">TOTAL EM OS</div><div class="kpi-value">' + fmtMoney(faturamentoTotal) + '</div><div class="kpi-sub">Valor total ao cliente</div></div>',
      '  </div>',
      '  <div class="kpi-card" onclick="appActions.toggleCompany()">',
      '    <div class="kpi-icon kpi-emerald">' + (ui.companyUnlocked ? '📈' : '🔒') + '</div>',
      '    <div><div class="kpi-label">LUCRO (RESTRITO)</div><div class="kpi-value">' + (ui.companyUnlocked ? fmtMoney(lucroTotal) : 'Bloqueado') + '</div><div class="kpi-sub">' + (ui.companyUnlocked ? 'Clique para ocultar' : 'Clique e informe o PIN') + '</div></div>',
      '  </div>',
      '</div>',

      '<div class="hub-grid-2">',
      '  <div class="card">',
      '    <div class="eyebrow">PRÓXIMOS AGENDAMENTOS</div>',
      '    <div class="detail-list">' +
      (ags.length ? ags.slice(0, 5).map(function (ag) {
        var cli = getCliente(ag.clienteId);
        var vei = getVeiculo(ag.veiculoId);
        return '<div class="detail-row"><div><div style="font-weight:600;">' + esc(cli ? cli.nome : '-') + '</div><div style="font-size:12px;color:#71717a;">' + esc(vei ? (vei.modelo + ' • ' + vei.placa) : '-') + '</div></div><div class="detail-val"><div>' + fmtDate(ag.data) + ' ' + esc(ag.hora) + '</div><div>' + statusBadge(ag.status) + '</div></div></div>';
      }).join('') : '<p style="color:#71717a;margin-top:10px;">Nenhum agendamento nesta área.</p>') +
      '    </div>',
      '  </div>',
      '  <div class="card">',
      '    <div class="eyebrow">AÇÕES RÁPIDAS</div>',
      '    <div class="quick-tiles">',
      '      <button class="quick-tile" onclick="appActions.openAgendamentoModal()"><div class="tile-icon">📅</div><div class="tile-title">Agendar horário</div><div class="tile-desc">Marcar cliente, veículo e mecânico.</div></button>',
      '      <button class="quick-tile" onclick="appActions.openCheckinModal()"><div class="tile-icon">⏱️</div><div class="tile-title">Registrar chegada</div><div class="tile-desc">Horário de entrada e previsão de entrega.</div></button>',
      '      <button class="quick-tile" onclick="appActions.openOrcamentoModal()"><div class="tile-icon">📄</div><div class="tile-title">Gerar orçamento</div><div class="tile-desc">Com PDF do cliente e da equipe.</div></button>',
      '      <button class="quick-tile" onclick="appActions.openOSModal()"><div class="tile-icon">🔧</div><div class="tile-title">Abrir Ordem de Serviço</div><div class="tile-desc">Problema, diagnóstico, solução e custos.</div></button>',
      '      <button class="quick-tile" onclick="appActions.openClienteModal()"><div class="tile-icon">👤</div><div class="tile-title">Cadastrar cliente</div><div class="tile-desc">Novo cliente e hub de histórico.</div></button>',
      '      <button class="quick-tile" onclick="appActions.openVeiculoModal()"><div class="tile-icon">🚘</div><div class="tile-title">Cadastrar veículo</div><div class="tile-desc">Placa, modelo, ano e quilometragem.</div></button>',
      '    </div>',
      '  </div>',
      '</div>',

      '<div class="card section-gap">',
      '  <div class="toolbar">',
      '    <div><div class="eyebrow">PÁTIO AO VIVO</div><h3 style="font-size:16px;margin-top:2px;">Veículos atualmente na oficina</h3></div>',
      '    <button class="btn btn-sm" onclick="appActions.go(\'patio\')">Ver pátio completo →</button>',
      '  </div>',
      renderPatioTableHTML(patioRows),
      '</div>'
    ].join('');

    return html;
  }

  // ==================== RENDER: CLIENTES & HUB DO CLIENTE ====================
  function renderClientes() {
    var clis = scopedClientes();
    var veisAll = scopedVeiculos();
    var ossAll = scopedOrdens();
    var orcsAll = scopedOrcamentos();
    var html = [
      '<div class="card">',
      '  <div class="toolbar">',
      '    <div><div class="eyebrow">CADASTRO</div><h2 class="page-title">Clientes da Oficina</h2></div>',
      '    <button class="btn btn-primary" onclick="appActions.openClienteModal()">+ Novo Cliente</button>',
      '  </div>',
      '  <div class="table-wrap">',
      '    <table>',
      '      <thead><tr><th>Cliente</th><th>Telefone</th><th>CPF/CNPJ</th><th>Veículos</th><th>OS / Orçamentos</th><th>Ações</th></tr></thead>',
      '      <tbody>',
      (clis.length ? clis.map(function (c) {
        var veis = veisAll.filter(function (v) { return v.clienteId === c.id; });
        var oss = ossAll.filter(function (o) { return o.clienteId === c.id; });
        var orcs = orcsAll.filter(function (o) { return o.clienteId === c.id; });
        return [
          '<tr>',
          '  <td><strong style="color:#e11d24;cursor:pointer;" onclick="appActions.openClienteHub(\'' + c.id + '\')">' + esc(c.nome) + '</strong><div style="font-size:12px;color:#71717a;">' + esc(c.endereco || '-') + '</div></td>',
          '  <td>' + esc(c.telefone || '-') + renderWhatsAppLinkHTML(c.telefone) + '</td>',
          '  <td>' + esc(c.documento || '-') + '</td>',
          '  <td>' + (veis.length ? veis.map(function (v) { return '<span class="badge badge-slate" style="margin:2px;">' + esc(v.modelo + ' (' + v.placa + ')') + '</span>'; }).join('') : '<span style="color:#a1a1aa;">Nenhum</span>') + '</td>',
          '  <td>' + oss.length + ' OS • ' + orcs.length + ' Orç.</td>',
          '  <td>',
          '    <div class="filter-group">',
          '      <button class="btn btn-sm btn-primary" onclick="appActions.openClienteHub(\'' + c.id + '\')">Abrir Hub</button>',
          '      <button class="btn btn-sm" onclick="appActions.openClienteModal(\'' + c.id + '\')">Editar</button>',
          '      <button class="btn btn-sm" onclick="appActions.deleteCliente(\'' + c.id + '\')">Excluir</button>',
          '    </div>',
          '  </td>',
          '</tr>'
        ].join('');
      }).join('') : '<tr><td colspan="6" style="text-align:center;color:#71717a;padding:24px;">Nenhum cliente nesta área.</td></tr>'),
      '      </tbody>',
      '    </table>',
      '  </div>',
      '</div>'
    ].join('');
    return html;
  }

  function renderClienteHub() {
    var clis = scopedClientes();
    var c = clis.find(function (x) { return x.id === ui.selectedClienteId; }) || clis[0];
    if (!c) return renderClientes();
    ui.selectedClienteId = c.id;

    var veis = scopedVeiculos().filter(function (v) { return v.clienteId === c.id; });
    var orcs = scopedOrcamentos().filter(function (o) { return o.clienteId === c.id; });
    var oss = scopedOrdens().filter(function (o) { return o.clienteId === c.id; });
    var ags = scopedAgendamentos().filter(function (a) { return a.clienteId === c.id; });
    var pat = scopedPatio().filter(function (p) { return p.clienteId === c.id && p.etapa !== 'Entregue'; });
    var activeTab = ui.hubTab || 'os';
    var osAbertasList = oss.filter(function (o) { return o.status !== 'Concluída' && o.status !== 'Entregue'; });
    var osConclList = oss.filter(function (o) { return o.status === 'Concluída' || o.status === 'Entregue'; });
    var osAbertas = osAbertasList.length;
    var osConcl = osConclList.length;
    var ticketAcumulado = oss.reduce(function (acc, o) { return acc + (Number(o.valorTotal) || 0); }, 0);

    var hubTabContent = '';
    var hubSectionTitle = 'ORDENS DE SERVIÇO DO CLIENTE';
    if (activeTab === 'veiculos') {
      hubSectionTitle = 'VEÍCULOS DO CLIENTE (' + veis.length + ')';
      hubTabContent = veis.length ? [
        '<div class="table-wrap"><table>',
        '<thead><tr><th>Placa</th><th>Veículo</th><th>Ano / Cor</th><th>Combustível / KM</th><th>Ações</th></tr></thead>',
        '<tbody>',
        veis.map(function (v) {
          return [
            '<tr>',
            '  <td><span class="badge badge-blue" style="font-size:12.5px;">' + esc(v.placa) + '</span></td>',
            '  <td><strong>' + esc(v.marca + ' ' + v.modelo) + '</strong><div style="font-size:12px;color:#71717a;">' + esc(v.obs || '') + '</div></td>',
            '  <td>' + esc(v.ano || '-') + ' • ' + esc(v.cor || '-') + '</td>',
            '  <td>' + esc(v.combustivel || '-') + ' • ' + esc(v.km || '-') + ' km</td>',
            '  <td><div class="filter-group">',
            '    <button class="btn btn-sm btn-primary" onclick="appActions.openOSModal(null, \'' + v.clienteId + '\', \'' + v.id + '\')">Abrir OS</button>',
            '    <button class="btn btn-sm" onclick="appActions.openOrcamentoModal(null, \'' + v.clienteId + '\', null, \'' + v.id + '\')">Orçamento</button>',
            '    <button class="btn btn-sm" onclick="appActions.openVeiculoModal(\'' + v.id + '\')">Editar</button>',
            '    <button class="btn btn-sm" onclick="appActions.deleteVeiculo(\'' + v.id + '\')">Excluir</button>',
            '  </div></td>',
            '</tr>'
          ].join('');
        }).join(''),
        '</tbody></table></div>'
      ].join('') : '<p style="color:#71717a;padding:16px 0;">Nenhum veículo cadastrado para este cliente.</p>';
    } else if (activeTab === 'orcamentos') {
      hubSectionTitle = 'ORÇAMENTOS DO CLIENTE (' + orcs.length + ')';
      hubTabContent = renderOrcamentosTableHTML(orcs);
    } else if (activeTab === 'agendamentos') {
      hubSectionTitle = 'AGENDAMENTOS DO CLIENTE (' + ags.length + ')';
      hubTabContent = ags.length ? [
        '<div class="table-wrap"><table>',
        '<thead><tr><th>Data &amp; Hora</th><th>Veículo</th><th>Serviço Previsto</th><th>Mecânico</th><th>Status</th><th>Ações</th></tr></thead>',
        '<tbody>',
        ags.map(function (a) {
          var vei = getVeiculo(a.veiculoId);
          var mec = getMecanico(a.mecanicoId);
          return [
            '<tr>',
            '  <td><strong>' + fmtDate(a.data) + '</strong><div style="font-size:12px;color:#e11d24;font-weight:700;">' + esc(a.hora) + '</div></td>',
            '  <td>' + esc(vei ? (vei.marca + ' ' + vei.modelo + ' (' + vei.placa + ')') : '-') + '</td>',
            '  <td>' + esc(a.servico) + '<div style="font-size:11.5px;color:#71717a;">Duração est.: ' + esc(a.previsaoHoras || 2) + 'h</div></td>',
            '  <td>' + esc(mec ? mec.nome : 'A definir') + '</td>',
            '  <td>' + statusBadge(a.status) + '</td>',
            '  <td><div class="filter-group">',
            (a.status !== 'Chegou / No Pátio' && a.status !== 'Concluído' && a.status !== 'Cancelado'
              ? '<button class="btn btn-sm btn-success" onclick="appActions.checkinFromAgenda(\'' + a.id + '\')">Chegou (Pátio)</button>'
              : ''),
            '    <button class="btn btn-sm" onclick="appActions.openAgendamentoModal(\'' + a.id + '\')">Editar</button>',
            '    <button class="btn btn-sm" onclick="appActions.deleteAgendamento(\'' + a.id + '\')">Excluir</button>',
            '  </div></td>',
            '</tr>'
          ].join('');
        }).join(''),
        '</tbody></table></div>'
      ].join('') : '<p style="color:#71717a;padding:16px 0;">Nenhum agendamento para este cliente.</p>';
    } else if (activeTab === 'patio') {
      hubSectionTitle = 'VEÍCULOS NO PÁTIO (' + pat.length + ')';
      hubTabContent = renderPatioTableHTML(pat);
    } else if (activeTab === 'os-abertas') {
      hubSectionTitle = 'ORDENS DE SERVIÇO ABERTAS (' + osAbertas + ')';
      hubTabContent = renderOSTableHTML(osAbertasList);
    } else if (activeTab === 'os-concluidas') {
      hubSectionTitle = 'ORDENS DE SERVIÇO CONCLUÍDAS (' + osConcl + ')';
      hubTabContent = renderOSTableHTML(osConclList);
    } else {
      hubSectionTitle = 'ORDENS DE SERVIÇO DO CLIENTE (' + oss.length + ')';
      hubTabContent = renderOSTableHTML(oss);
    }

    return [
      '<div class="card hub-top-bar">',
      '  <div>',
      '    <div class="eyebrow">HUB OPERACIONAL COM HISTÓRICO COMPLETO DE ATENDIMENTO, DOCUMENTOS E RELACIONAMENTO</div>',
      '    <div class="page-title">' + esc(c.nome) + '</div>',
      '  </div>',
      '  <div class="filter-group">',
      '    <button class="btn" onclick="appActions.go(\'clientes\')">← Voltar</button>',
      '    <button class="btn" onclick="appActions.openClienteModal(\'' + c.id + '\')">✎ Editar cadastro</button>',
      '    <button class="btn btn-primary" onclick="appActions.openVeiculoModal(null, \'' + c.id + '\')">🚗 Novo veículo</button>',
      '  </div>',
      '</div>',

      '<div class="hero-banner section-gap">',
      '  <div>',
      '    <div class="eyebrow">CENTRAL DO CLIENTE</div>',
      '    <h1 class="hero-title">' + esc(c.nome) + '</h1>',
      '    <div class="hero-subtitle">' + esc(c.endereco || 'Endereço não cadastrado') + '</div>',
      '    <div class="hero-chips">',
      '      <span class="info-chip">📞 ' + esc(c.telefone || '-') + renderWhatsAppLinkHTML(c.telefone) + '</span>',
      '      <span class="info-chip">🪪 ' + esc(c.documento || 'Sem documento') + '</span>',
      '      <span class="info-chip">📅 Desde ' + esc(c.criadoEm || '-') + '</span>',
      '    </div>',
      '  </div>',
      '  <div class="hero-actions">',
      '    <button class="btn btn-primary" onclick="appActions.openOSModal(null, \'' + c.id + '\')">🔧 Nova OS</button>',
      '    <button class="btn" onclick="appActions.openOrcamentoModal(null, \'' + c.id + '\')">📄 Novo orçamento</button>',
      '    <button class="btn" onclick="appActions.openCheckinModal(null, \'' + c.id + '\')">⏱️ Registrar chegada</button>',
      '    <button class="btn" onclick="appActions.openAgendamentoModal(null, \'' + c.id + '\')">📅 Novo agendamento</button>',
      '  </div>',
      '</div>',

      '<div class="kpi-grid">',
      '  <div class="kpi-card' + (activeTab === 'veiculos' ? ' kpi-card-active' : '') + '" onclick="appActions.setHubTab(\'veiculos\', true)"><div class="kpi-icon kpi-blue">🚗</div><div><div class="kpi-label">VEÍCULOS</div><div class="kpi-value">' + veis.length + '</div></div></div>',
      '  <div class="kpi-card' + (activeTab === 'orcamentos' ? ' kpi-card-active' : '') + '" onclick="appActions.setHubTab(\'orcamentos\', true)"><div class="kpi-icon kpi-amber">📄</div><div><div class="kpi-label">ORÇAMENTOS</div><div class="kpi-value">' + orcs.length + '</div></div></div>',
      '  <div class="kpi-card' + (activeTab === 'os-abertas' ? ' kpi-card-active' : '') + '" onclick="appActions.setHubTab(\'os-abertas\', true)"><div class="kpi-icon kpi-cyan">🔧</div><div><div class="kpi-label">OS ABERTAS</div><div class="kpi-value">' + osAbertas + '</div></div></div>',
      '  <div class="kpi-card' + (activeTab === 'agendamentos' ? ' kpi-card-active' : '') + '" onclick="appActions.setHubTab(\'agendamentos\', true)"><div class="kpi-icon kpi-purple">📅</div><div><div class="kpi-label">AGENDAMENTOS</div><div class="kpi-value">' + ags.length + '</div></div></div>',
      '  <div class="kpi-card' + (activeTab === 'patio' ? ' kpi-card-active' : '') + '" onclick="appActions.setHubTab(\'patio\', true)"><div class="kpi-icon kpi-rose">⏱️</div><div><div class="kpi-label">NO PÁTIO</div><div class="kpi-value">' + pat.length + '</div></div></div>',
      '  <div class="kpi-card' + (activeTab === 'os' ? ' kpi-card-active' : '') + '" onclick="appActions.setHubTab(\'os\', true)"><div class="kpi-icon kpi-slate">📋</div><div><div class="kpi-label">TOTAL DE OS</div><div class="kpi-value">' + oss.length + '</div></div></div>',
      '  <div class="kpi-card' + (activeTab === 'os-concluidas' ? ' kpi-card-active' : '') + '" onclick="appActions.setHubTab(\'os-concluidas\', true)"><div class="kpi-icon kpi-green">✅</div><div><div class="kpi-label">OS CONCLUÍDAS</div><div class="kpi-value">' + osConcl + '</div></div></div>',
      '  <div class="kpi-card" onclick="appActions.setHubTab(\'os\', true)"><div class="kpi-icon kpi-emerald">💵</div><div><div class="kpi-label">TICKET ACUMULADO</div><div class="kpi-value">' + fmtMoney(ticketAcumulado) + '</div></div></div>',
      '</div>',

      '<div class="hub-grid-2">',
      '  <div class="card">',
      '    <div class="eyebrow">CONTATO PRINCIPAL</div>',
      '    <h3 style="font-size:18px;margin-top:4px;">' + esc(c.nome) + '</h3>',
      '    <div class="detail-list">',
      '      <div class="detail-row"><span class="detail-key">E-mail</span><span class="detail-val">' + esc(c.email || '-') + '</span></div>',
      '      <div class="detail-row"><span class="detail-key">Telefone</span><span class="detail-val">' + esc(c.telefone || '-') + renderWhatsAppLinkHTML(c.telefone) + '</span></div>',
      '      <div class="detail-row"><span class="detail-key">CPF/CNPJ</span><span class="detail-val">' + esc(c.documento || '-') + '</span></div>',
      '      <div class="detail-row"><span class="detail-key">Observações</span><span class="detail-val">' + esc(c.observacoes || '-') + '</span></div>',
      '      <div class="detail-row"><span class="detail-key">Status</span><span class="detail-val"><span class="badge badge-green">Ativo</span></span></div>',
      '    </div>',
      '  </div>',
      '  <div class="card">',
      '    <div class="eyebrow">AÇÕES RÁPIDAS</div>',
      '    <div class="quick-tiles">',
      '      <button class="quick-tile" onclick="appActions.openVeiculoModal(null, \'' + c.id + '\')"><div class="tile-icon">🚗</div><div class="tile-title">Cadastrar veículo</div><div class="tile-desc">Adicionar carro já vinculado ao cliente.</div></button>',
      '      <button class="quick-tile" onclick="appActions.openOrcamentoModal(null, \'' + c.id + '\')"><div class="tile-icon">📄</div><div class="tile-title">Gerar orçamento</div><div class="tile-desc">Abrir orçamento pré-selecionado.</div></button>',
      '      <button class="quick-tile" onclick="appActions.openOSModal(null, \'' + c.id + '\')"><div class="tile-icon">🔧</div><div class="tile-title">Abrir OS</div><div class="tile-desc">Iniciar ordem de serviço em um clique.</div></button>',
      '      <button class="quick-tile" onclick="appActions.openCheckinModal(null, \'' + c.id + '\')"><div class="tile-icon">⏱️</div><div class="tile-title">Registrar chegada</div><div class="tile-desc">Controlar entrada e previsão de entrega.</div></button>',
      '      <button class="quick-tile" onclick="appActions.openAgendamentoModal(null, \'' + c.id + '\')"><div class="tile-icon">📅</div><div class="tile-title">Agenda</div><div class="tile-desc">Marcar retorno, revisão ou entrega.</div></button>',
      '      <button class="quick-tile" onclick="appActions.go(\'os\')"><div class="tile-icon">📑</div><div class="tile-title">Ver todas as OS</div><div class="tile-desc">Emitir PDFs do cliente ou equipe.</div></button>',
      '    </div>',
      '  </div>',
      '</div>',

      '<div class="card section-gap" id="clienteHubDetailsCard">',
      '  <div class="toolbar" style="margin-bottom:12px;">',
      '    <div class="eyebrow">' + hubSectionTitle + '</div>',
      '    <div class="filter-group">',
      '      <button class="btn btn-sm ' + (activeTab === 'veiculos' ? 'btn-primary' : '') + '" onclick="appActions.setHubTab(\'veiculos\')">Veículos (' + veis.length + ')</button>',
      '      <button class="btn btn-sm ' + (activeTab === 'orcamentos' ? 'btn-primary' : '') + '" onclick="appActions.setHubTab(\'orcamentos\')">Orçamentos (' + orcs.length + ')</button>',
      '      <button class="btn btn-sm ' + (activeTab === 'os-abertas' ? 'btn-primary' : '') + '" onclick="appActions.setHubTab(\'os-abertas\')">OS Abertas (' + osAbertas + ')</button>',
      '      <button class="btn btn-sm ' + (activeTab === 'agendamentos' ? 'btn-primary' : '') + '" onclick="appActions.setHubTab(\'agendamentos\')">Agendamentos (' + ags.length + ')</button>',
      '      <button class="btn btn-sm ' + (activeTab === 'patio' ? 'btn-primary' : '') + '" onclick="appActions.setHubTab(\'patio\')">No Pátio (' + pat.length + ')</button>',
      '      <button class="btn btn-sm ' + (activeTab === 'os' ? 'btn-primary' : '') + '" onclick="appActions.setHubTab(\'os\')">Todas OS (' + oss.length + ')</button>',
      '      <button class="btn btn-sm ' + (activeTab === 'os-concluidas' ? 'btn-primary' : '') + '" onclick="appActions.setHubTab(\'os-concluidas\')">Concluídas (' + osConcl + ')</button>',
      '    </div>',
      '  </div>',
      hubTabContent,
      '</div>'
    ].join('');
  }

  // ==================== RENDER: VEÍCULOS ====================
  function renderVeiculos() {
    var veis = scopedVeiculos();
    return [
      '<div class="card">',
      '  <div class="toolbar">',
      '    <div><div class="eyebrow">FROTA CADASTRADA</div><h2 class="page-title">Veículos</h2></div>',
      '    <button class="btn btn-primary" onclick="appActions.openVeiculoModal()">+ Novo Veículo</button>',
      '  </div>',
      '  <div class="table-wrap">',
      '    <table>',
      '      <thead><tr><th>Placa</th><th>Veículo</th><th>Ano / Cor</th><th>Combustível / KM</th><th>Proprietário</th><th>Ações</th></tr></thead>',
      '      <tbody>',
      (veis.length ? veis.map(function (v) {
        var cli = getCliente(v.clienteId);
        return [
          '<tr>',
          '  <td><span class="badge badge-blue" style="font-size:12.5px;">' + esc(v.placa) + '</span></td>',
          '  <td><strong>' + esc(v.marca + ' ' + v.modelo) + '</strong><div style="font-size:12px;color:#71717a;">' + esc(v.obs || '') + '</div></td>',
          '  <td>' + esc(v.ano || '-') + ' • ' + esc(v.cor || '-') + '</td>',
          '  <td>' + esc(v.combustivel || '-') + ' • ' + esc(v.km || '-') + ' km</td>',
          '  <td>' + (cli ? '<span style="color:#e11d24;cursor:pointer;font-weight:600;" onclick="appActions.openClienteHub(\'' + cli.id + '\')">' + esc(cli.nome) + '</span>' : '-') + '</td>',
          '  <td><div class="filter-group">',
          '    <button class="btn btn-sm btn-primary" onclick="appActions.openOSModal(null, \'' + v.clienteId + '\', \'' + v.id + '\')">Abrir OS</button>',
          '    <button class="btn btn-sm" onclick="appActions.openVeiculoModal(\'' + v.id + '\')">Editar</button>',
          '    <button class="btn btn-sm" onclick="appActions.deleteVeiculo(\'' + v.id + '\')">Excluir</button>',
          '  </div></td>',
          '</tr>'
        ].join('');
      }).join('') : '<tr><td colspan="6" style="text-align:center;color:#71717a;padding:24px;">Nenhum veículo nesta área.</td></tr>'),
      '      </tbody>',
      '    </table>',
      '  </div>',
      '</div>'
    ].join('');
  }

  // ==================== RENDER: AGENDA ====================
  function renderAgenda() {
    var list = scopedAgendamentos().filter(function (a) {
      return ui.filterAgendaStatus === 'Todos' || a.status === ui.filterAgendaStatus;
    }).slice().sort(function (a, b) {
      return (a.data + ' ' + a.hora).localeCompare(b.data + ' ' + b.hora);
    });

    return [
      '<div class="card">',
      '  <div class="toolbar">',
      '    <div><div class="eyebrow">AGENDAMENTOS DE HORÁRIO</div><h2 class="page-title">Agenda da Oficina</h2></div>',
      '    <div class="filter-group">',
      '      <select class="select" style="width:180px;" onchange="appActions.setAgendaFilter(this.value)">',
      ['Todos', 'Agendado', 'Confirmado', 'Chegou / No Pátio', 'Concluído', 'Cancelado'].map(function (st) {
        return '<option value="' + st + '" ' + (ui.filterAgendaStatus === st ? 'selected' : '') + '>' + st + '</option>';
      }).join(''),
      '      </select>',
      '      <button class="btn btn-primary" onclick="appActions.openAgendamentoModal()">+ Novo Agendamento</button>',
      '    </div>',
      '  </div>',
      '  <div class="table-wrap">',
      '    <table>',
      '      <thead><tr><th>Data &amp; Hora</th><th>Cliente / Veículo</th><th>Serviço Previsto</th><th>Mecânico</th><th>Status</th><th>Ações</th></tr></thead>',
      '      <tbody>',
      (list.length ? list.map(function (a) {
        var cli = getCliente(a.clienteId);
        var vei = getVeiculo(a.veiculoId);
        var mec = getMecanico(a.mecanicoId);
        return [
          '<tr>',
          '  <td><strong>' + fmtDate(a.data) + '</strong><div style="font-size:12px;color:#e11d24;font-weight:700;">' + esc(a.hora) + '</div></td>',
          '  <td><strong>' + esc(cli ? cli.nome : '-') + '</strong><div style="font-size:12px;color:#71717a;">' + esc(vei ? (vei.marca + ' ' + vei.modelo + ' (' + vei.placa + ')') : '-') + '</div></td>',
          '  <td>' + esc(a.servico) + '<div style="font-size:11.5px;color:#71717a;">Duração est.: ' + esc(a.previsaoHoras || 2) + 'h</div></td>',
          '  <td>' + esc(mec ? mec.nome : 'A definir') + '</td>',
          '  <td>' + statusBadge(a.status) + '</td>',
          '  <td><div class="filter-group">',
          (a.status !== 'Chegou / No Pátio' && a.status !== 'Concluído' && a.status !== 'Cancelado'
            ? '<button class="btn btn-sm btn-success" onclick="appActions.checkinFromAgenda(\'' + a.id + '\')">Chegou (Pátio)</button>'
            : ''),
          '    <button class="btn btn-sm" onclick="appActions.openAgendamentoModal(\'' + a.id + '\')">Editar</button>',
          '    <button class="btn btn-sm" onclick="appActions.deleteAgendamento(\'' + a.id + '\')">Excluir</button>',
          '  </div></td>',
          '</tr>'
        ].join('');
      }).join('') : '<tr><td colspan="6" style="text-align:center;color:#71717a;padding:24px;">Nenhum agendamento encontrado.</td></tr>'),
      '      </tbody>',
      '    </table>',
      '  </div>',
      '</div>'
    ].join('');
  }

  // ==================== RENDER: PÁTIO & PERMANÊNCIA ====================
  function renderPatioTableHTML(list) {
    if (!list.length) {
      return '<p style="color:#71717a;margin-top:12px;">Nenhum veículo neste filtro.</p>';
    }
    return [
      '<div class="table-wrap"><table>',
      '<thead><tr><th>Veículo / Cliente</th><th>Horário de Chegada</th><th>Tempo na Oficina</th><th>Previsão de Entrega</th><th>Etapa / SLA</th><th>Ações</th></tr></thead>',
      '<tbody>',
      list.map(function (p) {
        var cli = getCliente(p.clienteId);
        var vei = getVeiculo(p.veiculoId);
        var isDone = p.etapa === 'Entregue';
        var sla = getSLAStatus(p.previsaoEntrega, isDone);
        return [
          '<tr>',
          '  <td><strong>' + esc(vei ? (vei.marca + ' ' + vei.modelo + ' (' + vei.placa + ')') : '-') + '</strong><div style="font-size:12px;color:#71717a;">' + esc(cli ? cli.nome : '-') + '</div></td>',
          '  <td>' + fmtDateTime(p.horarioChegada) + '</td>',
          '  <td><span class="live-timer ' + (sla.label === 'Atrasado' ? 'overdue' : '') + '" data-live-start="' + esc(p.horarioChegada) + '" data-live-end="' + esc(p.horarioSaida || '') + '">' + calcDurationText(p.horarioChegada, p.horarioSaida) + '</span></td>',
          '  <td>' + fmtDateTime(p.previsaoEntrega) + '</td>',
          '  <td>' + statusBadge(p.etapa) + ' <span class="badge ' + sla.cls + '">' + sla.label + '</span></td>',
          '  <td><div class="filter-group">',
          (p.osId ? '<button class="btn btn-sm" onclick="appActions.openOSModal(\'' + p.osId + '\')">Ver OS</button>' : '<button class="btn btn-sm btn-primary" onclick="appActions.openOSFromPatio(\'' + p.id + '\')">Abrir OS</button>'),
          (!isDone ? '<button class="btn btn-sm btn-success" onclick="appActions.marcarEntreguePatio(\'' + p.id + '\')">Entregar</button>' : ''),
          '    <button class="btn btn-sm" onclick="appActions.openCheckinModal(\'' + p.id + '\')">Editar</button>',
          '  </div></td>',
          '</tr>'
        ].join('');
      }).join(''),
      '</tbody></table></div>'
    ].join('');
  }

  function renderPatio() {
    var pat = scopedPatio();
    var ativos = pat.filter(function (p) { return p.etapa !== 'Entregue'; });
    var entregues = pat.filter(function (p) { return p.etapa === 'Entregue'; });

    return [
      '<div class="card">',
      '  <div class="toolbar">',
      '    <div>',
      '      <div class="eyebrow">CONTROLE DE PERMANÊNCIA AO VIVO</div>',
      '      <h2 class="page-title">Pátio: Chegada, Tempo na Oficina e Previsão de Entrega</h2>',
      '    </div>',
      '    <button class="btn btn-primary" onclick="appActions.openCheckinModal()">+ Registrar Chegada de Veículo</button>',
      '  </div>',
      '  <div class="patio-grid">',
      (ativos.length ? ativos.map(function (p) {
        var cli = getCliente(p.clienteId);
        var vei = getVeiculo(p.veiculoId);
        var mec = getMecanico(p.mecanicoId);
        var sla = getSLAStatus(p.previsaoEntrega, false);
        return [
          '<div class="patio-card ' + sla.cardCls + '">',
          '  <div class="toolbar">',
          '    <div>',
          '      <strong style="font-size:15px;">' + esc(vei ? (vei.marca + ' ' + vei.modelo) : 'Veículo') + '</strong> ',
          '      <span class="badge badge-blue">' + esc(vei ? vei.placa : '-') + '</span>',
          '      <div style="font-size:12px;color:#71717a;margin-top:2px;">Cliente: ' + esc(cli ? cli.nome : '-') + ' • Mec.: ' + esc(mec ? mec.nome : 'A definir') + '</div>',
          '    </div>',
          '    <span class="badge ' + sla.cls + '">' + sla.label + '</span>',
          '  </div>',
          '  <div class="time-metrics-row">',
          '    <div><div class="time-metric-label">Chegada</div><div class="time-metric-val">' + fmtDateTime(p.horarioChegada) + '</div></div>',
          '    <div><div class="time-metric-label">Tempo na Oficina</div><div class="time-metric-val live-timer ' + (sla.label === 'Atrasado' ? 'overdue' : '') + '" data-live-start="' + esc(p.horarioChegada) + '" data-live-end="">' + calcDurationText(p.horarioChegada, '') + '</div></div>',
          '    <div><div class="time-metric-label">Prev. Entrega</div><div class="time-metric-val">' + fmtDateTime(p.previsaoEntrega) + '</div></div>',
          '  </div>',
          '  <div class="toolbar">',
          '    <select class="select" style="width:170px;padding:5px 8px;font-size:12px;" onchange="appActions.changePatioStage(\'' + p.id + '\', this.value)">',
          ['Aguardando diagnóstico', 'Em execução', 'Aguardando peça', 'Pronto para entrega', 'Entregue'].map(function (et) {
            return '<option value="' + et + '" ' + (p.etapa === et ? 'selected' : '') + '>' + et + '</option>';
          }).join(''),
          '    </select>',
          '    <div class="filter-group">',
          (p.osId ? '<button class="btn btn-sm" onclick="appActions.openOSModal(\'' + p.osId + '\')">Abrir OS</button>' : '<button class="btn btn-sm btn-primary" onclick="appActions.openOSFromPatio(\'' + p.id + '\')">Gerar OS</button>'),
          '      <button class="btn btn-sm btn-success" onclick="appActions.marcarEntreguePatio(\'' + p.id + '\')">Entregar</button>',
          '      <button class="btn btn-sm" onclick="appActions.openCheckinModal(\'' + p.id + '\')">Editar</button>',
          '    </div>',
          '  </div>',
          '</div>'
        ].join('');
      }).join('') : '<p style="color:#71717a;padding:12px 0;">Nenhum veículo no pátio neste momento.</p>'),
      '  </div>',
      '</div>',

      entregues.length ? [
        '<div class="card section-gap">',
        '  <div class="eyebrow">HISTÓRICO RECENTE DE ENTREGAS</div>',
        renderPatioTableHTML(entregues),
        '</div>'
      ].join('') : ''
    ].join('');
  }

  // ==================== RENDER: ORÇAMENTOS ====================
  function renderOrcamentosTableHTML(list) {
    return [
      '  <div class="table-wrap">',
      '    <table>',
      '      <thead><tr>',
      '        <th>Código</th><th>Cliente / Veículo</th><th>Problema / Condições</th><th>Valor Total (Cliente)</th>',
      (ui.companyUnlocked ? '<th>Peças (Restrito)</th><th>Lucro (Restrito)</th>' : ''),
      '        <th>Status</th><th>PDFs &amp; Ações</th>',
      '      </tr></thead>',
      '      <tbody>',
      (list.length ? list.map(function (orc) {
        var cli = getCliente(orc.clienteId);
        var vei = getVeiculo(orc.veiculoId);
        var qtdItens = Array.isArray(orc.itens) ? orc.itens.length : 0;
        return [
          '<tr>',
          '  <td><strong>' + esc(orc.codigo) + '</strong><div style="font-size:11.5px;color:#71717a;">' + fmtDate(orc.data) + ' • ' + qtdItens + ' item(ns)</div></td>',
          '  <td><strong>' + esc(cli ? cli.nome : '-') + '</strong><div style="font-size:12px;color:#71717a;">' + esc(vei ? (vei.modelo + ' (' + vei.placa + ')') : '-') + '</div></td>',
          '  <td style="max-width:260px;"><div style="font-weight:500;">' + esc((orc.problema || '').slice(0, 70)) + '</div><div style="font-size:11.5px;color:#71717a;">' + esc(orc.formaPagamento || 'A combinar') + ' • Garantia: ' + esc(orc.garantia || '90 dias') + '</div></td>',
          '  <td><strong style="color:#15803d;">' + fmtMoney(orc.valorTotal) + '</strong>' + (Number(orc.desconto) > 0 ? '<div style="font-size:11px;color:#71717a;">Desc.: ' + fmtMoney(orc.desconto) + '</div>' : '') + '</td>',
          (ui.companyUnlocked ? '<td>' + fmtMoney(orc.valorPecas) + '</td><td><strong style="color:#e11d24;">' + fmtMoney(orc.valorLucro) + '</strong></td>' : ''),
          '  <td>' + statusBadge(orc.status) + '</td>',
          '  <td><div class="filter-group">',
          '    <button class="btn btn-sm" onclick="appActions.previewDoc(\'orcamento\', \'cliente\', \'' + orc.id + '\')" title="PDF sem peças e sem lucro">PDF Cliente</button>',
          '    <button class="btn btn-sm btn-warning" onclick="appActions.handleTeamPdf(\'orcamento\', \'' + orc.id + '\')" title="PDF completo da equipe com peças e lucro">' + (ui.companyUnlocked ? 'PDF Equipe' : '🔒 PDF Equipe') + '</button>',
          '    <button class="btn btn-sm btn-success" onclick="appActions.convertOrcToOS(\'' + orc.id + '\')">Virar OS</button>',
          '    <button class="btn btn-sm" onclick="appActions.openOrcamentoModal(\'' + orc.id + '\')">Editar</button>',
          '    <button class="btn btn-sm" onclick="appActions.deleteOrcamento(\'' + orc.id + '\')">Excluir</button>',
          '  </div></td>',
          '</tr>'
        ].join('');
      }).join('') : '<tr><td colspan="8" style="text-align:center;color:#71717a;padding:24px;">Nenhum orçamento encontrado.</td></tr>'),
      '      </tbody>',
      '    </table>',
      '  </div>'
    ].join('');
  }

  function renderOrcamentos() {
    var list = scopedOrcamentos().filter(function (o) {
      return ui.filterOrcStatus === 'Todos' || o.status === ui.filterOrcStatus;
    });
    var modelos = scopedModelosOrcamento();

    return [
      '<div class="card">',
      '  <div class="toolbar">',
      '    <div><div class="eyebrow">PROPOSTAS &amp; APROVAÇÃO</div><h2 class="page-title">Orçamentos</h2></div>',
      '    <div class="filter-group">',
      '      <select class="select" style="width:160px;" onchange="appActions.setOrcFilter(this.value)">',
      ['Todos', 'Rascunho', 'Enviado', 'Aprovado', 'Recusado'].map(function (st) {
        return '<option value="' + st + '" ' + (ui.filterOrcStatus === st ? 'selected' : '') + '>' + st + '</option>';
      }).join(''),
      '      </select>',
      '      <button class="btn" onclick="appActions.openModeloOrcamentoModal()">+ Novo Modelo Pré-definido</button>',
      '      <button class="btn btn-primary" onclick="appActions.openOrcamentoModal()">+ Novo Orçamento</button>',
      '    </div>',
      '  </div>',
      renderOrcamentosTableHTML(list),
      '</div>',

      '<div class="card section-gap">',
      '  <div class="toolbar">',
      '    <div>',
      '      <div class="eyebrow">BIBLIOTECA DA ELITE CAR</div>',
      '      <h3 style="font-size:16px;margin-top:2px;">Meus Modelos de Orçamento Pré-definidos</h3>',
      '      <div style="font-size:12.5px;color:#71717a;">Crie seus próprios modelos com peças, serviços e valores para reutilizar em novos orçamentos.</div>',
      '    </div>',
      '    <button class="btn btn-primary" onclick="appActions.openModeloOrcamentoModal()">+ Criar Novo Modelo</button>',
      '  </div>',
      (modelos.length ? [
        '  <div class="table-wrap"><table>',
        '    <thead><tr><th>Nome do Modelo</th><th>Serviço / Solução</th><th>Itens</th><th>Valor Base</th><th>Condições</th><th>Ações</th></tr></thead>',
        '    <tbody>',
        modelos.map(function (m) {
          var qtd = Array.isArray(m.itens) ? m.itens.length : 0;
          return [
            '<tr>',
            '  <td><strong>' + esc(m.nome) + '</strong></td>',
            '  <td style="max-width:260px;"><div style="font-size:12.5px;">' + esc((m.problema || m.solucao || '-').slice(0, 75)) + '</div></td>',
            '  <td><span class="badge badge-blue">' + qtd + ' item(ns)</span></td>',
            '  <td><strong style="color:#15803d;">' + fmtMoney(m.valorTotal) + '</strong></td>',
            '  <td style="font-size:12px;color:#52525b;">' + esc(m.prazoExecucao || '-') + ' • ' + esc(m.garantia || '-') + '</td>',
            '  <td><div class="filter-group">',
            '    <button class="btn btn-sm btn-primary" onclick="appActions.newOrcamentoFromModelo(\'' + m.id + '\')">Usar em Orçamento</button>',
            '    <button class="btn btn-sm" onclick="appActions.openModeloOrcamentoModal(\'' + m.id + '\')">Editar</button>',
            '    <button class="btn btn-sm" onclick="appActions.deleteModeloOrcamento(\'' + m.id + '\')">Excluir</button>',
            '  </div></td>',
            '</tr>'
          ].join('');
        }).join(''),
        '    </tbody>',
        '  </table></div>'
      ].join('') : '<div style="margin-top:14px;padding:18px;border:1px dashed #d4d4d8;border-radius:10px;text-align:center;color:#71717a;font-size:13px;">Você ainda não criou nenhum modelo pré-definido. Clique em <strong>+ Criar Novo Modelo</strong> ou salve qualquer orçamento como modelo.</div>'),
      '</div>'
    ].join('');
  }

  // ==================== RENDER: ORDENS DE SERVIÇO ====================
  function renderOSTableHTML(list) {
    if (!list.length) return '<p style="color:#71717a;padding:16px 0;">Nenhuma Ordem de Serviço encontrada.</p>';
    return [
      '<div class="table-wrap"><table>',
      '<thead><tr>',
      '  <th>OS</th><th>Cliente / Veículo</th><th>Chegada / Previsão</th><th>Problema / Solução (Cliente)</th><th>Valor Total</th>',
      (ui.companyUnlocked ? '<th>Peças (Restrito)</th><th>Lucro (Restrito)</th>' : ''),
      '  <th>Status</th><th>PDFs &amp; Ações</th>',
      '</tr></thead>',
      '<tbody>',
      list.map(function (os) {
        var cli = getCliente(os.clienteId);
        var vei = getVeiculo(os.veiculoId);
        var isDone = os.status === 'Concluída' || os.status === 'Entregue';
        var sla = getSLAStatus(os.previsaoEntrega, isDone);
        return [
          '<tr>',
          '  <td><strong>' + esc(os.codigo) + '</strong><div style="font-size:11.5px;color:#71717a;">' + fmtDate(os.criadoEm) + '</div></td>',
          '  <td><strong>' + esc(cli ? cli.nome : '-') + '</strong><div style="font-size:12px;color:#71717a;">' + esc(vei ? (vei.marca + ' ' + vei.modelo + ' • ' + vei.placa) : '-') + '</div></td>',
          '  <td><div style="font-size:11.5px;">Chegada: ' + fmtDateTime(os.horarioChegada) + '</div><div class="live-timer ' + (sla.label === 'Atrasado' ? 'overdue' : '') + '" style="font-size:12px;" data-live-start="' + esc(os.horarioChegada) + '" data-live-end="' + esc(os.horarioSaida || '') + '">' + calcDurationText(os.horarioChegada, os.horarioSaida) + '</div><div style="font-size:11.5px;color:#71717a;">Prev.: ' + fmtDateTime(os.previsaoEntrega) + '</div></td>',
          '  <td style="max-width:250px;"><div style="font-weight:600;">' + esc((os.problema || '').slice(0, 65)) + '</div><div style="font-size:11.5px;color:#52525b;">Sol.: ' + esc((os.solucao || '-').slice(0, 65)) + '</div></td>',
          '  <td><strong style="color:#15803d;">' + fmtMoney(os.valorTotal) + '</strong></td>',
          (ui.companyUnlocked ? '<td>' + fmtMoney(os.valorPecas) + '</td><td><strong style="color:#e11d24;">' + fmtMoney(os.valorLucro) + '</strong></td>' : ''),
          '  <td>' + statusBadge(os.status) + '</td>',
          '  <td><div class="filter-group">',
          '    <button class="btn btn-sm" onclick="appActions.previewDoc(\'os\', \'cliente\', \'' + os.id + '\')" title="PDF do Cliente (Problema, Diagnóstico, Solução e Valor Total)">PDF Cliente</button>',
          '    <button class="btn btn-sm btn-warning" onclick="appActions.handleTeamPdf(\'os\', \'' + os.id + '\')" title="PDF da Equipe (Inclui peças, lucro e dados da equipe)">' + (ui.companyUnlocked ? 'PDF Equipe' : '🔒 PDF Equipe') + '</button>',
          '    <button class="btn btn-sm btn-primary" onclick="appActions.openOSModal(\'' + os.id + '\')">Abrir</button>',
          '    <button class="btn btn-sm" onclick="appActions.deleteOS(\'' + os.id + '\')">Excluir</button>',
          '  </div></td>',
          '</tr>'
        ].join('');
      }).join(''),
      '</tbody></table></div>'
    ].join('');
  }

  function renderOS() {
    var list = scopedOrdens().filter(function (o) {
      return ui.filterOSStatus === 'Todos' || o.status === ui.filterOSStatus;
    });
    return [
      '<div class="card">',
      '  <div class="toolbar">',
      '    <div>',
      '      <div class="eyebrow">EXECUÇÃO DE SERVIÇOS</div>',
      '      <h2 class="page-title">Ordens de Serviço (OS)</h2>',
      '    </div>',
      '    <div class="filter-group">',
      '      <select class="select" style="width:170px;" onchange="appActions.setOSFilter(this.value)">',
      ['Todos', 'Aberta', 'Em Análise', 'Em Execução', 'Aguardando Peça', 'Concluída', 'Entregue'].map(function (st) {
        return '<option value="' + st + '" ' + (ui.filterOSStatus === st ? 'selected' : '') + '>' + st + '</option>';
      }).join(''),
      '      </select>',
      '      <button class="btn btn-primary" onclick="appActions.openOSModal()">+ Nova Ordem de Serviço</button>',
      '    </div>',
      '  </div>',
      '  <div style="margin-top:10px;padding:10px 14px;border-radius:8px;background:' + (ui.companyUnlocked ? '#f0fdf4;border:1px solid #86efac;' : '#fffbeb;border:1px solid #fcd34d;') + 'font-size:12.5px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">',
      '    <span>' + (ui.companyUnlocked ? '🔓 <strong>Modo Empresa ativo:</strong> Valor das peças e lucro estão visíveis apenas para sua equipe.' : '🔒 <strong>Modo Balcão (Cliente):</strong> Valor das peças e valor do lucro estão ocultos por segurança.') + '</span>',
      '    <button class="btn btn-sm ' + (ui.companyUnlocked ? '' : 'btn-warning') + '" onclick="appActions.toggleCompany()">' + (ui.companyUnlocked ? 'Bloquear agora' : 'Desbloquear com PIN') + '</button>',
      '  </div>',
      renderOSTableHTML(list),
      '</div>'
    ].join('');
  }

  // ==================== RENDER: EQUIPE & CONFIGURAÇÕES ====================
  function renderEquipe() {
    return [
      '<div class="card">',
      '  <div class="toolbar">',
      '    <div><div class="eyebrow">TIME TÉCNICO ELITE CAR (' + teamCountText().toUpperCase() + ')</div><h2 class="page-title">Equipe &amp; Áreas Individuais</h2></div>',
      '    <button class="btn btn-primary" onclick="appActions.openMecanicoModal()">+ Adicionar Mecânico</button>',
      '  </div>',
      '  <p style="font-size:13px;color:#52525b;margin-top:6px;">Cada mecânico possui sua própria área isolada no sistema. Ao selecionar um mecânico, apenas os clientes, veículos, agendamentos, pátio, orçamentos e OS dele ficam visíveis.</p>',
      '  <div class="table-wrap"><table>',
      '    <thead><tr><th>Nome</th><th>Cargo / Especialidade</th><th>Telefone</th><th>OS Atribuídas</th><th>Ações</th></tr></thead>',
      '    <tbody>',
      state.equipe.map(function (m) {
        var count = state.ordens.filter(function (o) { return o.mecanicoId === m.id; }).length;
        var isActive = ui.activeMecanicoId === m.id;
        return [
          '<tr>',
          '  <td><strong>' + esc(m.nome) + '</strong> ' + (isActive ? '<span class="badge badge-green">Área Ativa</span>' : '') + '</td>',
          '  <td>' + esc(m.cargo) + '</td>',
          '  <td>' + esc(m.telefone || '-') + '</td>',
          '  <td><span class="badge badge-blue">' + count + ' OS</span></td>',
          '  <td><div class="filter-group"><button class="btn btn-sm btn-primary" onclick="appActions.selectMecanico(\'' + m.id + '\')">Entrar na Área</button><button class="btn btn-sm" onclick="appActions.openMecanicoModal(\'' + m.id + '\')">Editar</button><button class="btn btn-sm" onclick="appActions.deleteMecanico(\'' + m.id + '\')">Remover</button></div></td>',
          '</tr>'
        ].join('');
      }).join(''),
      '    </tbody>',
      '  </table></div>',
      '</div>'
    ].join('');
  }

  function renderConfiguracoes() {
    var sbCfg = window.EliteSupabase ? window.EliteSupabase.getConfig() : { url: '', anonKey: '', lastSyncAt: '' };
    var sbReady = window.EliteSupabase && window.EliteSupabase.isConfigured();
    return [
      '<div class="hub-grid-2">',
      '  <div class="card">',
      '    <div class="eyebrow">DADOS DA OFICINA &amp; SEGURANÇA</div>',
      '    <h2 class="page-title" style="margin-bottom:14px;">Configurações Gerais</h2>',
      '    <form id="formConfig">',
      '      <div class="form-grid">',
      '        <div class="form-field full"><label>Nome da Oficina</label><input class="input" id="cfgNome" value="' + esc(state.oficina.nome) + '" required /></div>',
      '        <div class="form-field"><label>CNPJ</label><input class="input" id="cfgCnpj" value="' + esc(state.oficina.cnpj) + '" /></div>',
      '        <div class="form-field"><label>Telefone / WhatsApp</label><input class="input" id="cfgTel" value="' + esc(state.oficina.telefone) + '" /></div>',
      '        <div class="form-field full"><label>Endereço Completo</label><input class="input" id="cfgEnd" value="' + esc(state.oficina.endereco) + '" /></div>',
      '        <div class="form-field"><label>Operador Responsável</label><input class="input" id="cfgOp" value="' + esc(state.oficina.operador || '') + '" /></div>',
      '        <div class="form-field"><label>PIN do Modo Empresa (Peças &amp; Lucro)</label><button type="button" class="btn" onclick="appActions.openChangePinModal()">Alterar PIN</button><div style="font-size:11.5px;color:' + (state.oficina.pinPadrao ? '#b4141a' : '#71717a') + ';margin-top:5px;">' + (state.oficina.pinPadrao ? '⚠ Ainda usando o PIN padrão. Altere agora.' : 'PIN personalizado definido e protegido.') + '</div></div>',
      '      </div>',
      '      <div style="margin-top:16px;"><button type="submit" class="btn btn-primary">Salvar Configurações</button></div>',
      '    </form>',
      '  </div>',
      '  <div class="card">',
      '    <div class="eyebrow">BACKUP &amp; DADOS LOCAIS</div>',
      '    <h2 class="page-title" style="margin-bottom:10px;">Exportar / Importar Banco de Dados</h2>',
      '    <p style="font-size:13px;color:#52525b;margin-bottom:10px;">Todos os dados ficam salvos automaticamente neste navegador. Se o histórico do navegador for limpo, eles se perdem. Baixe um backup toda semana e guarde o arquivo em outro lugar (pen drive, e-mail ou nuvem).</p>',
      '    <p style="font-size:12.5px;margin-bottom:16px;color:#3f3f46;"><strong>Último backup:</strong> ' + lastBackupText() + '<br><span style="color:#71717a;">Backup, restauração e restauração da demonstração exigem o PIN da Empresa, pois o arquivo contém custos e lucro.</span></p>',
      '    <div class="filter-group" style="flex-direction:column;align-items:stretch;">',
      '      <button class="btn btn-primary" onclick="appActions.exportBackup()">⬇ Baixar Backup Completo (.json)</button>',
      '      <label class="btn" style="cursor:pointer;">⬆ Restaurar Backup (.json)<input type="file" accept=".json" style="display:none;" onchange="appActions.importBackup(this)" /></label>',
      '      <button class="btn btn-danger" onclick="appActions.resetDemo()">Restaurar Dados de Demonstração</button>',
      '    </div>',
      '  </div>',
      '</div>',

      '<div class="card section-gap">',
      '  <div class="toolbar">',
      '    <div>',
      '      <div class="eyebrow">NUVEM &amp; STORAGE (POSTGRES + BUCKET)</div>',
      '      <h2 class="page-title">Integração Supabase</h2>',
      '      <div style="font-size:12.5px;color:#71717a;">Rode o arquivo <code>supabase/schema.sql</code> no SQL Editor do Supabase, cole a URL e a Anon Key abaixo para sincronizar tabelas e enviar arquivos ao bucket <code>oficina-arquivos</code>.</div>',
      '    </div>',
      '    <span class="badge ' + (sbReady ? 'badge-green' : 'badge-amber') + '">' + (sbReady ? 'Configurado' : 'Não configurado') + '</span>',
      '  </div>',
      '  <form id="formSupabaseConfig" style="margin-top:12px;">',
      '    <div class="form-grid">',
      '      <div class="form-field"><label>Supabase Project URL</label><input class="input" id="sbUrl" placeholder="https://seu-projeto.supabase.co" value="' + esc(sbCfg.url) + '" required /></div>',
      '      <div class="form-field"><label>Supabase Anon Public Key</label><input class="input" id="sbKey" type="password" placeholder="eyJ..." value="' + esc(sbCfg.anonKey) + '" required /></div>',
      '    </div>',
      '    <div class="filter-group" style="margin-top:14px;">',
      '      <button type="submit" class="btn btn-primary">Salvar &amp; Testar Conexão</button>',
      '      <button type="button" class="btn btn-success" onclick="appActions.supabaseUploadData()">⬆ Enviar Dados para o Supabase</button>',
      '      <button type="button" class="btn" onclick="appActions.supabaseDownloadData()">⬇ Baixar Dados do Supabase</button>',
      '      <button type="button" class="btn btn-warning" onclick="appActions.supabaseUploadBackupFile()">☁ Enviar Backup (.json) ao Storage</button>',
      '      <label class="btn" style="cursor:pointer;">📎 Subir Arquivo ao Storage<input type="file" style="display:none;" onchange="appActions.supabaseUploadCustomFile(this)" /></label>',
      '    </div>',
      (sbCfg.lastSyncAt ? '<div style="margin-top:10px;font-size:12px;color:#71717a;">Última sincronização Supabase: ' + fmtDateTime(sbCfg.lastSyncAt) + '</div>' : ''),
      (function () {
        var sess = window.EliteSupabase && window.EliteSupabase.getSession();
        var userEmail = sess && sess.user && sess.user.email ? sess.user.email : '';
        if (!userEmail) return '';
        return '<div style="margin-top:12px;padding-top:12px;border-top:1px solid #e4e4e7;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">' +
          '<span style="font-size:12.5px;color:#52525b;">Conectado como: <strong>' + esc(userEmail) + '</strong></span>' +
          '<button type="button" class="btn btn-sm btn-danger" onclick="appActions.logoutSupabase()">Sair da conta</button>' +
        '</div>';
      })(),
      '  </form>',
      '</div>'
    ].join('');
  }

  function render() {
    var main = document.getElementById('mainContent');
    if (ui.view === 'dashboard') main.innerHTML = renderDashboard();
    else if (ui.view === 'clientes') main.innerHTML = renderClientes();
    else if (ui.view === 'cliente-hub') main.innerHTML = renderClienteHub();
    else if (ui.view === 'veiculos') main.innerHTML = renderVeiculos();
    else if (ui.view === 'agenda') main.innerHTML = renderAgenda();
    else if (ui.view === 'patio') main.innerHTML = renderPatio();
    else if (ui.view === 'orcamentos') main.innerHTML = renderOrcamentos();
    else if (ui.view === 'os') main.innerHTML = renderOS();
    else if (ui.view === 'equipe') main.innerHTML = renderEquipe();
    else if (ui.view === 'configuracoes') {
      main.innerHTML = renderConfiguracoes();
      var formCfg = document.getElementById('formConfig');
      if (formCfg) {
        formCfg.onsubmit = function (e) {
          e.preventDefault();
          state.oficina.nome = document.getElementById('cfgNome').value.trim();
          state.oficina.cnpj = document.getElementById('cfgCnpj').value.trim();
          state.oficina.telefone = document.getElementById('cfgTel').value.trim();
          state.oficina.endereco = document.getElementById('cfgEnd').value.trim();
          state.oficina.operador = document.getElementById('cfgOp').value.trim();
          saveState();
          updateChromeStatus();
          showToast('Configurações salvas!', 'success');
        };
      }
      var formSb = document.getElementById('formSupabaseConfig');
      if (formSb && window.EliteSupabase) {
        formSb.onsubmit = function (e) {
          e.preventDefault();
          var url = document.getElementById('sbUrl').value.trim();
          var key = document.getElementById('sbKey').value.trim();
          window.EliteSupabase.saveConfig(url, key);
          window.EliteSupabase.testConnection().then(function () {
            render();
            showToast('Conexão com o Supabase verificada com sucesso!', 'success');
          }).catch(function (err) {
            render();
            showToast(err.message || 'Falha ao conectar no Supabase.', 'error');
          });
        };
      }
    }
    updateChromeStatus();
  }

  // ==================== MODAIS CRUD ====================
  function buildClienteOptions(selectedId) {
    var list = scopedClientes();
    return list.map(function (c) {
      return '<option value="' + c.id + '" ' + (c.id === selectedId ? 'selected' : '') + '>' + esc(c.nome) + '</option>';
    }).join('');
  }

  function buildVeiculoOptions(clienteId, selectedVeiculoId) {
    var baseVeis = scopedVeiculos();
    var veis = clienteId ? baseVeis.filter(function (v) { return v.clienteId === clienteId; }) : baseVeis;
    if (!veis.length) veis = baseVeis;
    return veis.map(function (v) {
      return '<option value="' + v.id + '" ' + (v.id === selectedVeiculoId ? 'selected' : '') + '>' + esc(v.marca + ' ' + v.modelo + ' (' + v.placa + ')') + '</option>';
    }).join('');
  }

  function buildMecanicoOptions(selectedId) {
    return '<option value="">-- Selecione --</option>' + state.equipe.map(function (m) {
      return '<option value="' + m.id + '" ' + (m.id === selectedId ? 'selected' : '') + '>' + esc(m.nome + ' — ' + m.cargo) + '</option>';
    }).join('');
  }

  function bindClienteVeiculoCascade(selCliId, selVeiId) {
    var sc = document.getElementById(selCliId);
    var sv = document.getElementById(selVeiId);
    if (!sc || !sv) return;
    sc.onchange = function () {
      sv.innerHTML = buildVeiculoOptions(sc.value, '');
    };
  }

  function openClienteModal(id) {
    var item = id ? getCliente(id) : null;
    openModal(item ? 'Editar Cliente' : 'Novo Cliente', [
      '<form id="formCliente">',
      '  <div class="form-grid">',
      '    <div class="form-field full"><label>Nome Completo / Razão Social *</label><input class="input" id="fCliNome" value="' + esc(item ? item.nome : '') + '" required /></div>',
      '    <div class="form-field"><label>Telefone / WhatsApp *</label><input class="input" id="fCliTel" value="' + esc(item ? item.telefone : '') + '" required /></div>',
      '    <div class="form-field"><label>CPF / CNPJ</label><input class="input" id="fCliDoc" value="' + esc(item ? item.documento : '') + '" /></div>',
      '    <div class="form-field"><label>E-mail</label><input class="input" type="email" id="fCliEmail" value="' + esc(item ? item.email : '') + '" /></div>',
      '    <div class="form-field"><label>Endereço</label><input class="input" id="fCliEnd" value="' + esc(item ? item.endereco : '') + '" /></div>',
      '    <div class="form-field full"><label>Observações</label><textarea class="textarea" id="fCliObs">' + esc(item ? item.observacoes : '') + '</textarea></div>',
      '  </div>',
      '  <div class="modal-footer"><button type="button" class="btn" onclick="closeModal()">Cancelar</button><button type="submit" class="btn btn-primary">Salvar Cliente</button></div>',
      '</form>'
    ].join(''));

    document.getElementById('formCliente').onsubmit = function (e) {
      e.preventDefault();
      var data = {
        id: item ? item.id : uid('cli'),
        mecanicoId: item ? (item.mecanicoId || defaultMecanicoIdForCreate()) : defaultMecanicoIdForCreate(),
        nome: document.getElementById('fCliNome').value.trim(),
        telefone: document.getElementById('fCliTel').value.trim(),
        documento: document.getElementById('fCliDoc').value.trim(),
        email: document.getElementById('fCliEmail').value.trim(),
        endereco: document.getElementById('fCliEnd').value.trim(),
        observacoes: document.getElementById('fCliObs').value.trim(),
        criadoEm: item ? item.criadoEm : fmtDateTime(new Date().toISOString())
      };
      if (item) {
        var idx = state.clientes.findIndex(function (x) { return x.id === item.id; });
        state.clientes[idx] = data;
      } else {
        state.clientes.unshift(data);
      }
      saveState();
      closeModal();
      render();
      showToast('Cliente salvo com sucesso!', 'success');
    };
  }

  function openVeiculoModal(id, presetClienteId) {
    var item = id ? getVeiculo(id) : null;
    var clis = scopedClientes();
    var cliId = item ? item.clienteId : (presetClienteId || (clis[0] ? clis[0].id : ''));
    openModal(item ? 'Editar Veículo' : 'Novo Veículo', [
      '<form id="formVeiculo">',
      '  <div class="form-grid">',
      '    <div class="form-field full"><label>Cliente Proprietário *</label><select class="select" id="fVeiCli" required>' + buildClienteOptions(cliId) + '</select></div>',
      '    <div class="form-field"><label>Placa *</label><input class="input" id="fVeiPlaca" value="' + esc(item ? item.placa : '') + '" placeholder="ABC1D23" required /></div>',
      '    <div class="form-field"><label>Marca *</label><input class="input" id="fVeiMarca" value="' + esc(item ? item.marca : '') + '" placeholder="Ex: Honda" required /></div>',
      '    <div class="form-field"><label>Modelo *</label><input class="input" id="fVeiMod" value="' + esc(item ? item.modelo : '') + '" placeholder="Ex: Civic 2.0" required /></div>',
      '    <div class="form-field"><label>Ano</label><input class="input" id="fVeiAno" value="' + esc(item ? item.ano : '') + '" /></div>',
      '    <div class="form-field"><label>Cor</label><input class="input" id="fVeiCor" value="' + esc(item ? item.cor : '') + '" /></div>',
      '    <div class="form-field"><label>Combustível</label><input class="input" id="fVeiComb" value="' + esc(item ? item.combustivel : 'Flex') + '" /></div>',
      '    <div class="form-field"><label>Quilometragem</label><input class="input" id="fVeiKm" value="' + esc(item ? item.km : '') + '" /></div>',
      '    <div class="form-field full"><label>Observações</label><textarea class="textarea" id="fVeiObs">' + esc(item ? item.obs : '') + '</textarea></div>',
      '  </div>',
      '  <div class="modal-footer"><button type="button" class="btn" onclick="closeModal()">Cancelar</button><button type="submit" class="btn btn-primary">Salvar Veículo</button></div>',
      '</form>'
    ].join(''));

    document.getElementById('formVeiculo').onsubmit = function (e) {
      e.preventDefault();
      var data = {
        id: item ? item.id : uid('vei'),
        clienteId: document.getElementById('fVeiCli').value,
        mecanicoId: item ? (item.mecanicoId || defaultMecanicoIdForCreate()) : defaultMecanicoIdForCreate(),
        placa: document.getElementById('fVeiPlaca').value.trim().toUpperCase(),
        marca: document.getElementById('fVeiMarca').value.trim(),
        modelo: document.getElementById('fVeiMod').value.trim(),
        ano: document.getElementById('fVeiAno').value.trim(),
        cor: document.getElementById('fVeiCor').value.trim(),
        combustivel: document.getElementById('fVeiComb').value.trim(),
        km: document.getElementById('fVeiKm').value.trim(),
        obs: document.getElementById('fVeiObs').value.trim()
      };
      if (item) {
        var idx = state.veiculos.findIndex(function (x) { return x.id === item.id; });
        state.veiculos[idx] = data;
      } else {
        state.veiculos.unshift(data);
      }
      saveState();
      closeModal();
      render();
      showToast('Veículo salvo!', 'success');
    };
  }

  function openAgendamentoModal(id, presetClienteId) {
    var item = id ? state.agendamentos.find(function (a) { return a.id === id; }) : null;
    var clis = scopedClientes();
    var cliId = item ? item.clienteId : (presetClienteId || (clis[0] ? clis[0].id : ''));
    var veiId = item ? item.veiculoId : '';
    var today = new Date().toISOString().slice(0, 10);

    openModal(item ? 'Editar Agendamento' : 'Novo Agendamento de Horário', [
      '<form id="formAg">',
      '  <div class="form-grid">',
      '    <div class="form-field"><label>Cliente *</label><select class="select" id="fAgCli" required>' + buildClienteOptions(cliId) + '</select></div>',
      '    <div class="form-field"><label>Veículo *</label><select class="select" id="fAgVei" required>' + buildVeiculoOptions(cliId, veiId) + '</select></div>',
      '    <div class="form-field"><label>Data *</label><input class="input" type="date" id="fAgData" value="' + esc(item ? item.data : today) + '" required /></div>',
      '    <div class="form-field"><label>Horário *</label><input class="input" type="time" id="fAgHora" value="' + esc(item ? item.hora : '09:00') + '" required /></div>',
      '    <div class="form-field"><label>Mecânico Responsável</label><select class="select" id="fAgMec">' + buildMecanicoOptions(item ? item.mecanicoId : defaultMecanicoIdForCreate()) + '</select></div>',
      '    <div class="form-field"><label>Status</label><select class="select" id="fAgSt">',
      ['Agendado', 'Confirmado', 'Chegou / No Pátio', 'Concluído', 'Cancelado'].map(function (st) {
        return '<option value="' + st + '" ' + ((item ? item.status : 'Agendado') === st ? 'selected' : '') + '>' + st + '</option>';
      }).join(''),
      '    </select></div>',
      '    <div class="form-field full"><label>Serviço / Motivo *</label><input class="input" id="fAgServ" value="' + esc(item ? item.servico : '') + '" placeholder="Ex: Revisão 30.000 km + alinhamento" required /></div>',
      '    <div class="form-field"><label>Duração Estimada (horas)</label><input class="input" type="number" step="0.5" id="fAgDur" value="' + esc(item ? item.previsaoHoras : 3) + '" /></div>',
      '    <div class="form-field"><label>Observações</label><input class="input" id="fAgObs" value="' + esc(item ? item.obs : '') + '" /></div>',
      '  </div>',
      '  <div class="modal-footer"><button type="button" class="btn" onclick="closeModal()">Cancelar</button><button type="submit" class="btn btn-primary">Salvar Agendamento</button></div>',
      '</form>'
    ].join(''));

    bindClienteVeiculoCascade('fAgCli', 'fAgVei');
    document.getElementById('formAg').onsubmit = function (e) {
      e.preventDefault();
      var data = {
        id: item ? item.id : uid('ag'),
        clienteId: document.getElementById('fAgCli').value,
        veiculoId: document.getElementById('fAgVei').value,
        data: document.getElementById('fAgData').value,
        hora: document.getElementById('fAgHora').value,
        mecanicoId: document.getElementById('fAgMec').value,
        status: document.getElementById('fAgSt').value,
        servico: document.getElementById('fAgServ').value.trim(),
        previsaoHoras: Number(document.getElementById('fAgDur').value) || 2,
        obs: document.getElementById('fAgObs').value.trim()
      };
      if (item) {
        var idx = state.agendamentos.findIndex(function (x) { return x.id === item.id; });
        state.agendamentos[idx] = data;
      } else {
        state.agendamentos.unshift(data);
      }
      saveState();
      closeModal();
      render();
      showToast('Agendamento salvo!', 'success');
    };
  }

  function openCheckinModal(id, presetClienteId, presetVeiculoId) {
    var item = id ? state.patio.find(function (p) { return p.id === id; }) : null;
    var clis = scopedClientes();
    var cliId = item ? item.clienteId : (presetClienteId || (clis[0] ? clis[0].id : ''));
    var veiId = item ? item.veiculoId : (presetVeiculoId || '');
    var nowStr = toLocalInputValue(new Date());
    var defPrevStr = toLocalInputValue(new Date(Date.now() + 4 * 3600 * 1000));

    openModal(item ? 'Editar Registro no Pátio' : 'Registrar Chegada na Oficina', [
      '<form id="formPatio">',
      '  <div class="form-grid">',
      '    <div class="form-field"><label>Cliente *</label><select class="select" id="fPatCli" required>' + buildClienteOptions(cliId) + '</select></div>',
      '    <div class="form-field"><label>Veículo *</label><select class="select" id="fPatVei" required>' + buildVeiculoOptions(cliId, veiId) + '</select></div>',
      '    <div class="form-field"><label>Horário de Chegada *</label><input class="input" type="datetime-local" id="fPatCheg" value="' + esc(item ? item.horarioChegada : nowStr) + '" required /></div>',
      '    <div class="form-field"><label>Previsão de Entrega *</label><input class="input" type="datetime-local" id="fPatPrev" value="' + esc(item ? item.previsaoEntrega : defPrevStr) + '" required /></div>',
      '    <div class="form-field"><label>Mecânico Responsável</label><select class="select" id="fPatMec">' + buildMecanicoOptions(item ? item.mecanicoId : defaultMecanicoIdForCreate()) + '</select></div>',
      '    <div class="form-field"><label>Etapa Atual</label><select class="select" id="fPatEtapa">',
      ['Aguardando diagnóstico', 'Em execução', 'Aguardando peça', 'Pronto para entrega', 'Entregue'].map(function (et) {
        return '<option value="' + et + '" ' + ((item ? item.etapa : 'Aguardando diagnóstico') === et ? 'selected' : '') + '>' + et + '</option>';
      }).join(''),
      '    </select></div>',
      '    <div class="form-field full"><label>Observações de Entrada / Avarias</label><textarea class="textarea" id="fPatObs">' + esc(item ? item.observacoes : '') + '</textarea></div>',
      '  </div>',
      '  <div class="modal-footer"><button type="button" class="btn" onclick="closeModal()">Cancelar</button><button type="submit" class="btn btn-primary">Salvar no Pátio</button></div>',
      '</form>'
    ].join(''));

    bindClienteVeiculoCascade('fPatCli', 'fPatVei');
    document.getElementById('formPatio').onsubmit = function (e) {
      e.preventDefault();
      var etapa = document.getElementById('fPatEtapa').value;
      var data = {
        id: item ? item.id : uid('pat'),
        clienteId: document.getElementById('fPatCli').value,
        veiculoId: document.getElementById('fPatVei').value,
        osId: item ? item.osId : '',
        mecanicoId: document.getElementById('fPatMec').value,
        horarioChegada: document.getElementById('fPatCheg').value,
        previsaoEntrega: document.getElementById('fPatPrev').value,
        horarioSaida: etapa === 'Entregue' ? (item && item.horarioSaida ? item.horarioSaida : toLocalInputValue(new Date())) : '',
        etapa: etapa,
        observacoes: document.getElementById('fPatObs').value.trim()
      };
      if (item) {
        var idx = state.patio.findIndex(function (x) { return x.id === item.id; });
        state.patio[idx] = data;
      } else {
        state.patio.unshift(data);
      }
      saveState();
      closeModal();
      render();
      showToast('Registro de pátio atualizado!', 'success');
    };
  }

  // ==================== EDITOR COMPARTILHADO DE ITENS ====================
  function attachItemsEditor(cfg) {
    var draftItens = cfg.draftItens;
    function recalcCompanyTotals() {
      if (!ui.companyUnlocked) return;
      var tot = parseFloat(document.getElementById(cfg.totalId).value) || 0;
      var pec = parseFloat(document.getElementById(cfg.pecasId).value) || 0;
      var out = parseFloat(document.getElementById(cfg.outrosId).value) || 0;
      document.getElementById(cfg.lucroId).value = (tot - pec - out).toFixed(2);
    }

    function updateTotals(forceTotal) {
      var bruto = 0;
      var custoPecasItens = 0;
      draftItens.forEach(function (it) {
        var q = Number(it.qtd) || 0;
        var vu = Number(it.valorUnit) || 0;
        var cu = Number(it.custoUnit) || 0;
        bruto += q * vu;
        custoPecasItens += q * cu;
      });
      var desc = parseFloat(document.getElementById(cfg.descId).value) || 0;
      if (forceTotal && draftItens.length > 0) {
        document.getElementById(cfg.totalId).value = Math.max(0, bruto - desc).toFixed(2);
      }
      if (ui.companyUnlocked && forceTotal && draftItens.length > 0) {
        document.getElementById(cfg.pecasId).value = custoPecasItens.toFixed(2);
      }
      recalcCompanyTotals();

      var sumEl = document.getElementById(cfg.summaryId);
      var totAtual = parseFloat(document.getElementById(cfg.totalId).value) || 0;
      sumEl.innerHTML = '<span>Itens (' + draftItens.length + '): <strong>' + fmtMoney(bruto) + '</strong></span>' +
        '<span>Desconto: <strong>- ' + fmtMoney(desc) + '</strong></span>' +
        '<span style="color:#15803d;">Total Final: <strong>' + fmtMoney(totAtual) + '</strong></span>';
    }

    function renderItems() {
      var tbody = document.getElementById(cfg.tbodyId);
      if (!draftItens.length) {
        tbody.innerHTML = '<tr><td colspan="' + (ui.companyUnlocked ? 7 : 6) + '" style="text-align:center;color:#71717a;padding:12px;">Nenhum item adicionado ainda. Use os botões <strong>+ Serviço</strong> ou <strong>+ Peça</strong> acima.</td></tr>';
        updateTotals(false);
        return;
      }
      tbody.innerHTML = draftItens.map(function (it, idx) {
        var sub = (Number(it.qtd) || 0) * (Number(it.valorUnit) || 0);
        return [
          '<tr data-idx="' + idx + '">',
          '  <td><select class="select it-tipo"><option value="Serviço" ' + (it.tipo === 'Serviço' ? 'selected' : '') + '>Serviço</option><option value="Peça" ' + (it.tipo === 'Peça' ? 'selected' : '') + '>Peça</option></select></td>',
          '  <td><input class="input it-desc" value="' + esc(it.descricao || '') + '" placeholder="Descrição do serviço ou peça" /></td>',
          '  <td><input class="input it-qtd" type="number" step="1" min="1" value="' + esc(it.qtd || 1) + '" /></td>',
          '  <td><input class="input it-val" type="number" step="0.01" min="0" value="' + esc(it.valorUnit || 0) + '" /></td>',
          (ui.companyUnlocked ? '<td><input class="input it-custo" type="number" step="0.01" min="0" value="' + esc(it.custoUnit || 0) + '" /></td>' : ''),
          '  <td><strong class="it-sub">' + fmtMoney(sub) + '</strong></td>',
          '  <td><button type="button" class="btn btn-sm it-del" title="Remover item">&times;</button></td>',
          '</tr>'
        ].join('');
      }).join('');

      tbody.querySelectorAll('tr[data-idx]').forEach(function (tr) {
        var idx = parseInt(tr.getAttribute('data-idx'), 10);
        tr.querySelector('.it-tipo').onchange = function () { draftItens[idx].tipo = this.value; };
        tr.querySelector('.it-desc').oninput = function () { draftItens[idx].descricao = this.value; };
        tr.querySelector('.it-qtd').oninput = function () {
          draftItens[idx].qtd = parseFloat(this.value) || 0;
          tr.querySelector('.it-sub').textContent = fmtMoney(draftItens[idx].qtd * (Number(draftItens[idx].valorUnit) || 0));
          updateTotals(true);
        };
        tr.querySelector('.it-val').oninput = function () {
          draftItens[idx].valorUnit = parseFloat(this.value) || 0;
          tr.querySelector('.it-sub').textContent = fmtMoney((Number(draftItens[idx].qtd) || 0) * draftItens[idx].valorUnit);
          updateTotals(true);
        };
        var custoInp = tr.querySelector('.it-custo');
        if (custoInp) {
          custoInp.oninput = function () {
            draftItens[idx].custoUnit = parseFloat(this.value) || 0;
            updateTotals(true);
          };
        }
        tr.querySelector('.it-del').onclick = function () {
          draftItens.splice(idx, 1);
          renderItems();
          updateTotals(true);
        };
      });
      updateTotals(false);
    }

    document.getElementById(cfg.btnServicoId).onclick = function () {
      draftItens.push({ tipo: 'Serviço', descricao: '', qtd: 1, valorUnit: 0, custoUnit: 0 });
      renderItems();
    };
    document.getElementById(cfg.btnPecaId).onclick = function () {
      draftItens.push({ tipo: 'Peça', descricao: '', qtd: 1, valorUnit: 0, custoUnit: 0 });
      renderItems();
    };
    document.getElementById(cfg.descId).addEventListener('input', function () {
      updateTotals(draftItens.length > 0);
    });
    if (ui.companyUnlocked) {
      [cfg.totalId, cfg.pecasId, cfg.outrosId].forEach(function (fid) {
        document.getElementById(fid).addEventListener('input', recalcCompanyTotals);
      });
    } else {
      document.getElementById(cfg.totalId).addEventListener('input', function () {
        updateTotals(false);
      });
    }
    renderItems();
    return { renderItems: renderItems, updateTotals: updateTotals };
  }

  function buildSelectOptions(list, selected) {
    return list.map(function (v) {
      return '<option value="' + esc(v) + '" ' + (v === selected ? 'selected' : '') + '>' + esc(v) + '</option>';
    }).join('');
  }

  // ==================== MODAL: MODELO DE ORÇAMENTO (CRIADO PELO USUÁRIO) ====================
  function openModeloOrcamentoModal(id) {
    var item = id ? (state.modelosOrcamento || []).find(function (m) { return m.id === id; }) : null;
    var draftItens = item && Array.isArray(item.itens)
      ? item.itens.map(function (it) { return Object.assign({}, it); })
      : [];

    var restrictedHtml = ui.companyUnlocked ? [
      '<div class="restricted-box unlocked">',
      '  <div class="eyebrow" style="color:#15803d;margin-bottom:8px;">🔓 RESTRITO À EMPRESA — CUSTOS PADRÃO E LUCRO DO MODELO</div>',
      '  <div class="form-grid-3">',
      '    <div class="form-field"><label>Valor das Peças (Custo R$)</label><input class="input" type="number" step="0.01" id="fModPecas" value="' + esc(item ? item.valorPecas : 0) + '" /></div>',
      '    <div class="form-field"><label>Outros Custos (R$)</label><input class="input" type="number" step="0.01" id="fModOutros" value="' + esc(item ? item.outrosCustos : 0) + '" /></div>',
      '    <div class="form-field"><label>Valor do Lucro (R$)</label><input class="input" type="number" step="0.01" id="fModLucro" value="' + esc(item ? item.valorLucro : 0) + '" /></div>',
      '  </div>',
      '  <div class="form-field" style="margin-top:8px;"><label>Observações Internas da Equipe</label><input class="input" id="fModObsInt" value="' + esc(item ? item.obsInternas : '') + '" /></div>',
      '</div>'
    ].join('') : '';

    openModal(item ? ('Editar Modelo: ' + item.nome) : 'Criar Novo Modelo de Orçamento', [
      '<form id="formModeloOrc">',
      '  <div class="form-field"><label>Nome do Modelo Pré-definido *</label><input class="input" id="fModNome" value="' + esc(item ? item.nome : '') + '" placeholder="Ex: Troca de Óleo Completo, Revisão de Freios..." required /></div>',
      '  <div class="client-visible-box">',
      '    <div class="eyebrow" style="color:#e11d24;margin-bottom:8px;">TEXTOS &amp; ITENS PADRÃO DO MODELO</div>',
      '    <div class="form-grid">',
      '      <div class="form-field full"><label>Problema Padrão</label><textarea class="textarea" id="fModProb">' + esc(item ? item.problema : '') + '</textarea></div>',
      '      <div class="form-field full"><label>Diagnóstico Padrão</label><textarea class="textarea" id="fModDiag">' + esc(item ? item.diagnostico : '') + '</textarea></div>',
      '      <div class="form-field full"><label>Solução Padrão</label><textarea class="textarea" id="fModSol">' + esc(item ? item.solucao : '') + '</textarea></div>',
      '    </div>',
      '    <div style="margin-top:12px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">',
      '      <span style="font-size:12px;font-weight:700;color:#1d1d21;">ITENS DO MODELO (PEÇAS E SERVIÇOS)</span>',
      '      <div class="filter-group">',
      '        <button type="button" class="btn btn-sm" id="btnModAddServ">+ Serviço / Mão de Obra</button>',
      '        <button type="button" class="btn btn-sm btn-primary" id="btnModAddPeca">+ Peça</button>',
      '      </div>',
      '    </div>',
      '    <div class="items-editor-wrap">',
      '      <table class="items-editor-table">',
      '        <thead><tr><th style="width:110px;">Tipo</th><th>Descrição</th><th style="width:68px;">Qtd</th><th style="width:110px;">Unit. Cliente</th>' + (ui.companyUnlocked ? '<th style="width:105px;">Custo Peça</th>' : '') + '<th style="width:95px;">Subtotal</th><th style="width:40px;"></th></tr></thead>',
      '        <tbody id="modItemsTbody"></tbody>',
      '      </table>',
      '      <div class="quote-summary-strip" id="modItemsSummary"></div>',
      '    </div>',
      '    <div class="form-grid-3" style="margin-top:12px;">',
      '      <div class="form-field"><label>Forma de Pagamento</label><select class="select" id="fModPgto">' + buildSelectOptions(FORMAS_PGTO_COMUNS, item ? item.formaPagamento : 'PIX / Cartão até 6x') + '</select></div>',
      '      <div class="form-field"><label>Prazo de Execução</label><select class="select" id="fModPrazo">' + buildSelectOptions(PRAZOS_EXEC_COMUNS, item ? item.prazoExecucao : 'Mesmo dia') + '</select></div>',
      '      <div class="form-field"><label>Garantia</label><select class="select" id="fModGar">' + buildSelectOptions(GARANTIAS_COMUNS, item ? item.garantia : '90 dias (3 meses)') + '</select></div>',
      '      <div class="form-field"><label>Desconto (R$)</label><input class="input" type="number" step="0.01" min="0" id="fModDesc" value="' + esc(item ? (item.desconto || 0) : 0) + '" /></div>',
      '      <div class="form-field"><label>Validade</label><select class="select" id="fModVal">' + buildSelectOptions(VALIDADES_COMUNS, item ? item.validade : '15 dias') + '</select></div>',
      '      <div class="form-field"><label>Valor Total Base (R$)</label><input class="input" type="number" step="0.01" id="fModTotal" value="' + esc(item ? item.valorTotal : 0) + '" /></div>',
      '    </div>',
      '  </div>',
      restrictedHtml,
      '  <div class="modal-footer">',
      '    <button type="button" class="btn" onclick="closeModal()">Cancelar</button>',
      '    <button type="submit" class="btn btn-primary">Salvar Modelo Pré-definido</button>',
      '  </div>',
      '</form>'
    ].join(''), true);

    attachItemsEditor({
      draftItens: draftItens,
      tbodyId: 'modItemsTbody',
      summaryId: 'modItemsSummary',
      btnServicoId: 'btnModAddServ',
      btnPecaId: 'btnModAddPeca',
      totalId: 'fModTotal',
      pecasId: 'fModPecas',
      outrosId: 'fModOutros',
      lucroId: 'fModLucro',
      descId: 'fModDesc'
    });

    document.getElementById('formModeloOrc').onsubmit = function (e) {
      e.preventDefault();
      if (!Array.isArray(state.modelosOrcamento)) state.modelosOrcamento = [];
      var total = parseFloat(document.getElementById('fModTotal').value) || 0;
      var pecas = ui.companyUnlocked
        ? (parseFloat(document.getElementById('fModPecas').value) || 0)
        : (draftItens.length ? draftItens.reduce(function (acc, it) { return acc + (Number(it.qtd) || 0) * (Number(it.custoUnit) || 0); }, 0) : (item ? item.valorPecas : 0));
      var outros = ui.companyUnlocked ? (parseFloat(document.getElementById('fModOutros').value) || 0) : (item ? item.outrosCustos : 0);
      var lucro = ui.companyUnlocked ? (parseFloat(document.getElementById('fModLucro').value) || 0) : (total - pecas - outros);
      var obsInt = ui.companyUnlocked ? document.getElementById('fModObsInt').value.trim() : (item ? item.obsInternas : '');

      var modelo = {
        id: item ? item.id : uid('mod'),
        mecanicoId: item ? (item.mecanicoId || defaultMecanicoIdForCreate()) : defaultMecanicoIdForCreate(),
        nome: document.getElementById('fModNome').value.trim(),
        problema: document.getElementById('fModProb').value.trim(),
        diagnostico: document.getElementById('fModDiag').value.trim(),
        solucao: document.getElementById('fModSol').value.trim(),
        itens: draftItens.filter(function (it) { return (it.descricao || '').trim() !== ''; }),
        formaPagamento: document.getElementById('fModPgto').value,
        prazoExecucao: document.getElementById('fModPrazo').value,
        garantia: document.getElementById('fModGar').value,
        desconto: parseFloat(document.getElementById('fModDesc').value) || 0,
        validade: document.getElementById('fModVal').value,
        valorTotal: total,
        valorPecas: pecas,
        outrosCustos: outros,
        valorLucro: lucro,
        obsInternas: obsInt
      };
      if (item) {
        var idx = state.modelosOrcamento.findIndex(function (x) { return x.id === item.id; });
        state.modelosOrcamento[idx] = modelo;
      } else {
        state.modelosOrcamento.unshift(modelo);
      }
      saveState();
      closeModal();
      render();
      showToast('Modelo "' + modelo.nome + '" salvo e disponível para orçamentos!', 'success');
    };
  }

  // ==================== MODAL: ORÇAMENTO ====================
  function openOrcamentoModal(id, presetClienteId, presetModeloId) {
    var item = id ? state.orcamentos.find(function (o) { return o.id === id; }) : null;
    var presetMod = (!item && presetModeloId)
      ? (state.modelosOrcamento || []).find(function (m) { return m.id === presetModeloId; })
      : null;
    var base = item || presetMod || null;
    var clis = scopedClientes();
    var cliId = item ? item.clienteId : (presetClienteId || (clis[0] ? clis[0].id : ''));
    var veiId = item ? item.veiculoId : '';
    var today = new Date().toISOString().slice(0, 10);
    var draftItens = base && Array.isArray(base.itens)
      ? base.itens.map(function (it) { return Object.assign({}, it); })
      : [];

    var restrictedHtml = ui.companyUnlocked ? [
      '<div class="restricted-box unlocked">',
      '  <div class="eyebrow" style="color:#15803d;margin-bottom:8px;">🔓 RESTRITO À EMPRESA — CUSTO DE PEÇAS E LUCRO (NÃO VISÍVEL AO CLIENTE)</div>',
      '  <div class="form-grid-3">',
      '    <div class="form-field"><label>Valor das Peças (Custo R$)</label><input class="input" type="number" step="0.01" id="fOrcPecas" value="' + esc(base ? (base.valorPecas || 0) : 0) + '" /></div>',
      '    <div class="form-field"><label>Outros Custos (R$)</label><input class="input" type="number" step="0.01" id="fOrcOutros" value="' + esc(base ? (base.outrosCustos || 0) : 0) + '" /></div>',
      '    <div class="form-field"><label>Valor do Lucro (R$)</label><input class="input" type="number" step="0.01" id="fOrcLucro" value="' + esc(base ? (base.valorLucro || 0) : 0) + '" /></div>',
      '  </div>',
      '  <div class="form-field" style="margin-top:8px;"><label>Observações Internas da Equipe</label><input class="input" id="fOrcObsInt" value="' + esc(base ? (base.obsInternas || '') : '') + '" /></div>',
      '</div>'
    ].join('') : [
      '<div class="restricted-box">',
      '  <div class="toolbar">',
      '    <div><strong style="color:#b45309;">🔒 Informações Restritas à Empresa</strong><div style="font-size:12px;color:#78350f;">Valor das peças e valor do lucro ocultos no Modo Balcão.</div></div>',
      '    <button type="button" class="btn btn-sm btn-warning" onclick="appActions.unlockThenReopen(\'orcamento\', \'' + esc(id || '') + '\')">Desbloquear (PIN)</button>',
      '  </div>',
      '</div>'
    ].join('');

    function renderModeloChipsHTML() {
      var listMod = scopedModelosOrcamento();
      if (!listMod.length) {
        return '<span style="font-size:12px;color:#71717a;">Nenhum modelo salvo ainda. Crie um clicando em <strong>+ Criar Novo Modelo</strong> ou preencha este orçamento e clique em <strong>💾 Salvar como Modelo</strong> abaixo.</span>';
      }
      return listMod.map(function (m) {
        return '<button type="button" class="preset-chip" data-preset-id="' + m.id + '">+ ' + esc(m.nome) + '</button>';
      }).join('');
    }

    openModal(item ? ('Orçamento ' + item.codigo) : 'Novo Orçamento — Elite Car', [
      '<form id="formOrc">',
      '  <div class="form-grid-3">',
      '    <div class="form-field"><label>Código</label><input class="input" id="fOrcCod" value="' + esc(item ? item.codigo : nextCode('ORC', state.orcamentos)) + '" required /></div>',
      '    <div class="form-field"><label>Data</label><input class="input" type="date" id="fOrcData" value="' + esc(item ? item.data : today) + '" /></div>',
      '    <div class="form-field"><label>Status</label><select class="select" id="fOrcSt">',
      ['Rascunho', 'Enviado', 'Aprovado', 'Recusado'].map(function (st) {
        return '<option value="' + st + '" ' + ((item ? item.status : 'Enviado') === st ? 'selected' : '') + '>' + st + '</option>';
      }).join(''),
      '    </select></div>',
      '    <div class="form-field"><label>Cliente *</label><select class="select" id="fOrcCli" required>' + buildClienteOptions(cliId) + '</select></div>',
      '    <div class="form-field"><label>Veículo *</label><select class="select" id="fOrcVei" required>' + buildVeiculoOptions(cliId, veiId) + '</select></div>',
      '    <div class="form-field"><label>Mecânico / Responsável</label><select class="select" id="fOrcMec">' + buildMecanicoOptions(item ? item.mecanicoId : defaultMecanicoIdForCreate()) + '</select></div>',
      '  </div>',

      '  <div class="preset-box">',
      '    <div class="toolbar">',
      '      <div><div class="eyebrow" style="color:#e11d24;">⚡ MEUS MODELOS PRÉ-DEFINIDOS</div><div style="font-size:12px;color:#71717a;">Clique em um modelo criado por você para preencher itens, descrição e condições.</div></div>',
      '      <button type="button" class="btn btn-sm" id="btnOpenNewModelFromOrc">+ Criar Novo Modelo</button>',
      '    </div>',
      '    <div class="preset-chips-bar" id="presetChipsBar">' + renderModeloChipsHTML() + '</div>',
      '  </div>',

      '  <div class="client-visible-box">',
      '    <div class="eyebrow" style="color:#e11d24;margin-bottom:8px;">👁️ INFORMAÇÕES VISÍVEIS AO CLIENTE</div>',
      '    <div class="form-grid">',
      '      <div class="form-field full"><label>Problema Relatado *</label><textarea class="textarea" id="fOrcProb" required>' + esc(base ? (base.problema || '') : '') + '</textarea></div>',
      '      <div class="form-field full"><label>Diagnóstico</label><textarea class="textarea" id="fOrcDiag">' + esc(base ? (base.diagnostico || '') : '') + '</textarea></div>',
      '      <div class="form-field full"><label>Solução Proposta</label><textarea class="textarea" id="fOrcSol">' + esc(base ? (base.solucao || '') : '') + '</textarea></div>',
      '    </div>',

      '    <div style="margin-top:12px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">',
      '      <span style="font-size:12px;font-weight:700;color:#1d1d21;">ITENS DO ORÇAMENTO (PEÇAS E SERVIÇOS)</span>',
      '      <div class="filter-group">',
      '        <button type="button" class="btn btn-sm" id="btnAddItemServico">+ Serviço / Mão de Obra</button>',
      '        <button type="button" class="btn btn-sm btn-primary" id="btnAddItemPeca">+ Peça</button>',
      '      </div>',
      '    </div>',
      '    <div class="items-editor-wrap">',
      '      <table class="items-editor-table">',
      '        <thead><tr><th style="width:110px;">Tipo</th><th>Descrição</th><th style="width:68px;">Qtd</th><th style="width:110px;">Unit. Cliente</th>' + (ui.companyUnlocked ? '<th style="width:105px;">Custo Peça</th>' : '') + '<th style="width:95px;">Subtotal</th><th style="width:40px;"></th></tr></thead>',
      '        <tbody id="orcItemsTbody"></tbody>',
      '      </table>',
      '      <div class="quote-summary-strip" id="orcItemsSummary"></div>',
      '    </div>',

      '    <div class="form-grid-3" style="margin-top:12px;">',
      '      <div class="form-field"><label>Forma de Pagamento</label><select class="select" id="fOrcPgto">' + buildSelectOptions(FORMAS_PGTO_COMUNS, base && base.formaPagamento ? base.formaPagamento : 'PIX / Cartão até 6x') + '</select></div>',
      '      <div class="form-field"><label>Prazo de Execução</label><select class="select" id="fOrcPrazo">' + buildSelectOptions(PRAZOS_EXEC_COMUNS, base && base.prazoExecucao ? base.prazoExecucao : 'Mesmo dia') + '</select></div>',
      '      <div class="form-field"><label>Garantia</label><select class="select" id="fOrcGarantia">' + buildSelectOptions(GARANTIAS_COMUNS, base && base.garantia ? base.garantia : '90 dias (3 meses)') + '</select></div>',
      '      <div class="form-field"><label>Desconto (R$)</label><input class="input" type="number" step="0.01" min="0" id="fOrcDesc" value="' + esc(base && base.desconto ? base.desconto : 0) + '" /></div>',
      '      <div class="form-field"><label>Validade do Orçamento</label><select class="select" id="fOrcVal">' + buildSelectOptions(VALIDADES_COMUNS, base && base.validade ? base.validade : '15 dias') + '</select></div>',
      '      <div class="form-field"><label>Valor Total ao Cliente (R$) *</label><input class="input" type="number" step="0.01" id="fOrcTotal" value="' + esc(base ? (base.valorTotal || 0) : 0) + '" required /></div>',
      '    </div>',
      '  </div>',
      restrictedHtml,
      '  <div id="saveAsModelBar" class="preset-box hidden" style="border-color:#e11d24;background:#fdeeee;">',
      '    <div class="toolbar">',
      '      <div style="flex:1;min-width:220px;"><label style="font-size:12px;font-weight:700;color:#b4141a;display:block;margin-bottom:4px;">Nome para salvar este orçamento como modelo pré-definido:</label><input class="input" id="fSaveModelName" placeholder="Ex: Revisão Completa 20k, Troca de Freios..." /></div>',
      '      <div class="filter-group">',
      '        <button type="button" class="btn btn-sm" id="btnCancelSaveModel">Cancelar</button>',
      '        <button type="button" class="btn btn-sm btn-primary" id="btnConfirmSaveModel">Confirmar Modelo</button>',
      '      </div>',
      '    </div>',
      '  </div>',
      '  <div class="modal-footer">',
      '    <button type="button" class="btn" id="btnToggleSaveModel" title="Salva os dados e itens atuais na sua lista de modelos pré-definidos">💾 Salvar como Modelo</button>',
      (item ? '<button type="button" class="btn" onclick="appActions.previewDoc(\'orcamento\', \'cliente\', \'' + item.id + '\')">PDF Cliente</button>' : ''),
      (item ? '<button type="button" class="btn btn-warning" onclick="appActions.handleTeamPdf(\'orcamento\', \'' + item.id + '\')">PDF Equipe</button>' : ''),
      '    <button type="button" class="btn" onclick="closeModal()">Cancelar</button>',
      '    <button type="submit" class="btn btn-primary">Salvar Orçamento</button>',
      '  </div>',
      '</form>'
    ].join(''), true);

    bindClienteVeiculoCascade('fOrcCli', 'fOrcVei');

    var editor = attachItemsEditor({
      draftItens: draftItens,
      tbodyId: 'orcItemsTbody',
      summaryId: 'orcItemsSummary',
      btnServicoId: 'btnAddItemServico',
      btnPecaId: 'btnAddItemPeca',
      totalId: 'fOrcTotal',
      pecasId: 'fOrcPecas',
      outrosId: 'fOrcOutros',
      lucroId: 'fOrcLucro',
      descId: 'fOrcDesc'
    });

    function bindModeloChipClicks() {
      document.getElementById('presetChipsBar').querySelectorAll('[data-preset-id]').forEach(function (btn) {
        btn.onclick = function () {
          var pid = btn.getAttribute('data-preset-id');
          var preset = (state.modelosOrcamento || []).find(function (p) { return p.id === pid; });
          if (!preset) return;
          var probEl = document.getElementById('fOrcProb');
          var diagEl = document.getElementById('fOrcDiag');
          var solEl = document.getElementById('fOrcSol');
          if (preset.problema) probEl.value = probEl.value.trim() ? (probEl.value.trim() + '\n• ' + preset.problema) : preset.problema;
          if (preset.diagnostico) diagEl.value = diagEl.value.trim() ? (diagEl.value.trim() + '\n• ' + preset.diagnostico) : preset.diagnostico;
          if (preset.solucao) solEl.value = solEl.value.trim() ? (solEl.value.trim() + '\n• ' + preset.solucao) : preset.solucao;
          if (preset.formaPagamento) document.getElementById('fOrcPgto').value = preset.formaPagamento;
          if (preset.prazoExecucao) document.getElementById('fOrcPrazo').value = preset.prazoExecucao;
          if (preset.garantia) document.getElementById('fOrcGarantia').value = preset.garantia;
          if (preset.validade) document.getElementById('fOrcVal').value = preset.validade;
          if (Array.isArray(preset.itens) && preset.itens.length) {
            preset.itens.forEach(function (it) { draftItens.push(Object.assign({}, it)); });
            editor.renderItems();
            editor.updateTotals(true);
          } else if (Number(preset.valorTotal) > 0) {
            var curTot = parseFloat(document.getElementById('fOrcTotal').value) || 0;
            document.getElementById('fOrcTotal').value = (curTot + Number(preset.valorTotal)).toFixed(2);
            editor.updateTotals(false);
          }
          showToast('Modelo "' + preset.nome + '" aplicado!', 'success');
        };
      });
    }

    bindModeloChipClicks();

    document.getElementById('btnOpenNewModelFromOrc').onclick = function () {
      openModeloOrcamentoModal();
    };

    var saveBar = document.getElementById('saveAsModelBar');
    document.getElementById('btnToggleSaveModel').onclick = function () {
      saveBar.classList.remove('hidden');
      document.getElementById('fSaveModelName').focus();
    };
    document.getElementById('btnCancelSaveModel').onclick = function () {
      saveBar.classList.add('hidden');
    };
    document.getElementById('btnConfirmSaveModel').onclick = function () {
      var nomeMod = document.getElementById('fSaveModelName').value.trim();
      if (!nomeMod) {
        showToast('Informe um nome para o modelo pré-definido.', 'warning');
        return;
      }
      if (!Array.isArray(state.modelosOrcamento)) state.modelosOrcamento = [];
      var total = parseFloat(document.getElementById('fOrcTotal').value) || 0;
      var pecas = ui.companyUnlocked
        ? (parseFloat(document.getElementById('fOrcPecas').value) || 0)
        : draftItens.reduce(function (acc, it) { return acc + (Number(it.qtd) || 0) * (Number(it.custoUnit) || 0); }, 0);
      var outros = ui.companyUnlocked ? (parseFloat(document.getElementById('fOrcOutros').value) || 0) : 0;
      var lucro = ui.companyUnlocked ? (parseFloat(document.getElementById('fOrcLucro').value) || 0) : (total - pecas - outros);
      var obsInt = ui.companyUnlocked ? document.getElementById('fOrcObsInt').value.trim() : '';

      state.modelosOrcamento.unshift({
        id: uid('mod'),
        mecanicoId: defaultMecanicoIdForCreate(),
        nome: nomeMod,
        problema: document.getElementById('fOrcProb').value.trim(),
        diagnostico: document.getElementById('fOrcDiag').value.trim(),
        solucao: document.getElementById('fOrcSol').value.trim(),
        itens: draftItens.filter(function (it) { return (it.descricao || '').trim() !== ''; }).map(function (it) { return Object.assign({}, it); }),
        formaPagamento: document.getElementById('fOrcPgto').value,
        prazoExecucao: document.getElementById('fOrcPrazo').value,
        garantia: document.getElementById('fOrcGarantia').value,
        desconto: parseFloat(document.getElementById('fOrcDesc').value) || 0,
        validade: document.getElementById('fOrcVal').value,
        valorTotal: total,
        valorPecas: pecas,
        outrosCustos: outros,
        valorLucro: lucro,
        obsInternas: obsInt
      });
      saveState();
      document.getElementById('fSaveModelName').value = '';
      saveBar.classList.add('hidden');
      document.getElementById('presetChipsBar').innerHTML = renderModeloChipsHTML();
      bindModeloChipClicks();
      showToast('Modelo "' + nomeMod + '" salvo e pronto para reutilizar!', 'success');
    };

    document.getElementById('formOrc').onsubmit = function (e) {
      e.preventDefault();
      var total = parseFloat(document.getElementById('fOrcTotal').value) || 0;
      var desc = parseFloat(document.getElementById('fOrcDesc').value) || 0;
      var pecas = ui.companyUnlocked
        ? (parseFloat(document.getElementById('fOrcPecas').value) || 0)
        : (draftItens.length ? draftItens.reduce(function (acc, it) { return acc + (Number(it.qtd) || 0) * (Number(it.custoUnit) || 0); }, 0) : (item ? item.valorPecas : 0));
      var outros = ui.companyUnlocked ? (parseFloat(document.getElementById('fOrcOutros').value) || 0) : (item ? item.outrosCustos : 0);
      var lucro = ui.companyUnlocked ? (parseFloat(document.getElementById('fOrcLucro').value) || 0) : (total - pecas - outros);
      var obsInt = ui.companyUnlocked ? document.getElementById('fOrcObsInt').value.trim() : (item ? item.obsInternas : '');

      var data = {
        id: item ? item.id : uid('orc'),
        codigo: document.getElementById('fOrcCod').value.trim(),
        clienteId: document.getElementById('fOrcCli').value,
        veiculoId: document.getElementById('fOrcVei').value,
        mecanicoId: document.getElementById('fOrcMec').value,
        data: document.getElementById('fOrcData').value,
        validade: document.getElementById('fOrcVal').value,
        formaPagamento: document.getElementById('fOrcPgto').value,
        prazoExecucao: document.getElementById('fOrcPrazo').value,
        garantia: document.getElementById('fOrcGarantia').value,
        desconto: desc,
        status: document.getElementById('fOrcSt').value,
        problema: document.getElementById('fOrcProb').value.trim(),
        diagnostico: document.getElementById('fOrcDiag').value.trim(),
        solucao: document.getElementById('fOrcSol').value.trim(),
        itens: draftItens.filter(function (it) { return (it.descricao || '').trim() !== ''; }),
        valorTotal: total,
        valorPecas: pecas,
        outrosCustos: outros,
        valorLucro: lucro,
        obsInternas: obsInt
      };
      if (item) {
        var idx = state.orcamentos.findIndex(function (x) { return x.id === item.id; });
        state.orcamentos[idx] = data;
      } else {
        state.orcamentos.unshift(data);
      }
      saveState();
      closeModal();
      render();
      showToast('Orçamento salvo!', 'success');
    };
  }

  // ==================== MODAL: ORDEM DE SERVIÇO ====================
  function openOSModal(id, presetClienteId, presetVeiculoId) {
    var item = id ? state.ordens.find(function (o) { return o.id === id; }) : null;
    var clis = scopedClientes();
    var cliId = item ? item.clienteId : (presetClienteId || (clis[0] ? clis[0].id : ''));
    var veiId = item ? item.veiculoId : (presetVeiculoId || '');
    var nowStr = toLocalInputValue(new Date());
    var prevStr = toLocalInputValue(new Date(Date.now() + 4 * 3600 * 1000));

    var restrictedHtml = ui.companyUnlocked ? [
      '<div class="restricted-box unlocked">',
      '  <div class="eyebrow" style="color:#15803d;margin-bottom:8px;">🔓 RESTRITO À EMPRESA — PEÇAS, LUCRO E OBSERVAÇÕES INTERNAS (NÃO VISÍVEL AO CLIENTE)</div>',
      '  <div class="form-grid-3">',
      '    <div class="form-field"><label>Valor das Peças (R$)</label><input class="input" type="number" step="0.01" id="fOsPecas" value="' + esc(item ? item.valorPecas : 0) + '" /></div>',
      '    <div class="form-field"><label>Outros Custos Internos (R$)</label><input class="input" type="number" step="0.01" id="fOsOutros" value="' + esc(item ? item.outrosCustos : 0) + '" /></div>',
      '    <div class="form-field"><label>Valor do Lucro (R$)</label><input class="input" type="number" step="0.01" id="fOsLucro" value="' + esc(item ? item.valorLucro : 0) + '" /></div>',
      '  </div>',
      '  <div class="form-grid" style="margin-top:8px;">',
      '    <div class="form-field"><label>Equipe Auxiliar</label><input class="input" id="fOsAux" value="' + esc(item ? item.auxiliares : '') + '" placeholder="Ex: Bruno Costa" /></div>',
      '    <div class="form-field"><label>Observações Internas</label><input class="input" id="fOsObsInt" value="' + esc(item ? item.obsInternas : '') + '" /></div>',
      '  </div>',
      '</div>'
    ].join('') : [
      '<div class="restricted-box">',
      '  <div class="toolbar">',
      '    <div><strong style="color:#b45309;">🔒 Restrito à Empresa (Valor das Peças &amp; Valor do Lucro)</strong><div style="font-size:12px;color:#78350f;">Protegido contra visualização do cliente. Desbloqueie o Modo Empresa para visualizar ou editar.</div></div>',
      '    <button type="button" class="btn btn-sm btn-warning" onclick="appActions.unlockThenReopen(\'os\', \'' + esc(id || '') + '\')">Desbloquear (PIN)</button>',
      '  </div>',
      '</div>'
    ].join('');

    openModal(item ? ('Ordem de Serviço ' + item.codigo) : 'Nova Ordem de Serviço', [
      '<form id="formOS">',
      '  <div class="form-grid-3">',
      '    <div class="form-field"><label>Número da OS</label><input class="input" id="fOsCod" value="' + esc(item ? item.codigo : nextCode('OS', state.ordens)) + '" required /></div>',
      '    <div class="form-field"><label>Status</label><select class="select" id="fOsSt">',
      ['Aberta', 'Em Análise', 'Em Execução', 'Aguardando Peça', 'Concluída', 'Entregue'].map(function (st) {
        return '<option value="' + st + '" ' + ((item ? item.status : 'Aberta') === st ? 'selected' : '') + '>' + st + '</option>';
      }).join(''),
      '    </select></div>',
      '    <div class="form-field"><label>Mecânico Responsável</label><select class="select" id="fOsMec">' + buildMecanicoOptions(item ? item.mecanicoId : '') + '</select></div>',
      '    <div class="form-field"><label>Cliente *</label><select class="select" id="fOsCli" required>' + buildClienteOptions(cliId) + '</select></div>',
      '    <div class="form-field"><label>Veículo *</label><select class="select" id="fOsVei" required>' + buildVeiculoOptions(cliId, veiId) + '</select></div>',
      '    <div class="form-field"><label>Tempo na Oficina</label><input class="input" value="' + esc(item ? calcDurationText(item.horarioChegada, item.horarioSaida) : 'Inicia ao salvar') + '" disabled /></div>',
      '    <div class="form-field"><label>Horário de Chegada</label><input class="input" type="datetime-local" id="fOsCheg" value="' + esc(item ? item.horarioChegada : nowStr) + '" required /></div>',
      '    <div class="form-field"><label>Previsão de Entrega</label><input class="input" type="datetime-local" id="fOsPrev" value="' + esc(item ? item.previsaoEntrega : prevStr) + '" required /></div>',
      '    <div class="form-field"><label>Saída / Entrega Real</label><input class="input" type="datetime-local" id="fOsSaida" value="' + esc(item ? (item.horarioSaida || '') : '') + '" /></div>',
      '  </div>',
      '  <div class="client-visible-box">',
      '    <div class="eyebrow" style="color:#e11d24;margin-bottom:8px;">👁️ INFORMAÇÕES QUE PODEM SER VISTAS PELO CLIENTE</div>',
      '    <div class="form-grid">',
      '      <div class="form-field full"><label>Problema *</label><textarea class="textarea" id="fOsProb" required>' + esc(item ? item.problema : '') + '</textarea></div>',
      '      <div class="form-field full"><label>Diagnóstico</label><textarea class="textarea" id="fOsDiag">' + esc(item ? item.diagnostico : '') + '</textarea></div>',
      '      <div class="form-field full"><label>Solução</label><textarea class="textarea" id="fOsSol">' + esc(item ? item.solucao : '') + '</textarea></div>',
      '      <div class="form-field full"><label>Valor Total para o Cliente (R$) *</label><input class="input" type="number" step="0.01" id="fOsTotal" value="' + esc(item ? item.valorTotal : 0) + '" required /></div>',
      '    </div>',
      '  </div>',
      restrictedHtml,
      '  <div class="modal-footer">',
      (item ? '<button type="button" class="btn" onclick="appActions.previewDoc(\'os\', \'cliente\', \'' + item.id + '\')">PDF Cliente</button>' : ''),
      (item ? '<button type="button" class="btn btn-warning" onclick="appActions.handleTeamPdf(\'os\', \'' + item.id + '\')">PDF Equipe</button>' : ''),
      '    <button type="button" class="btn" onclick="closeModal()">Cancelar</button>',
      '    <button type="submit" class="btn btn-primary">Salvar Ordem de Serviço</button>',
      '  </div>',
      '</form>'
    ].join(''), true);

    bindClienteVeiculoCascade('fOsCli', 'fOsVei');

    if (ui.companyUnlocked) {
      var recalcOs = function () {
        var tot = parseFloat(document.getElementById('fOsTotal').value) || 0;
        var pec = parseFloat(document.getElementById('fOsPecas').value) || 0;
        var out = parseFloat(document.getElementById('fOsOutros').value) || 0;
        document.getElementById('fOsLucro').value = (tot - pec - out).toFixed(2);
      };
      ['fOsTotal', 'fOsPecas', 'fOsOutros'].forEach(function (fid) {
        document.getElementById(fid).addEventListener('input', recalcOs);
      });
    }

    document.getElementById('formOS').onsubmit = function (e) {
      e.preventDefault();
      var total = parseFloat(document.getElementById('fOsTotal').value) || 0;
      var pecas = ui.companyUnlocked ? (parseFloat(document.getElementById('fOsPecas').value) || 0) : (item ? item.valorPecas : 0);
      var outros = ui.companyUnlocked ? (parseFloat(document.getElementById('fOsOutros').value) || 0) : (item ? item.outrosCustos : 0);
      var lucro = ui.companyUnlocked ? (parseFloat(document.getElementById('fOsLucro').value) || 0) : (item ? item.valorLucro : (total - pecas - outros));
      var aux = ui.companyUnlocked ? document.getElementById('fOsAux').value.trim() : (item ? item.auxiliares : '');
      var obsInt = ui.companyUnlocked ? document.getElementById('fOsObsInt').value.trim() : (item ? item.obsInternas : '');
      var st = document.getElementById('fOsSt').value;
      var saida = document.getElementById('fOsSaida').value;
      if (st === 'Entregue' && !saida) saida = toLocalInputValue(new Date());

      var data = {
        id: item ? item.id : uid('os'),
        codigo: document.getElementById('fOsCod').value.trim(),
        clienteId: document.getElementById('fOsCli').value,
        veiculoId: document.getElementById('fOsVei').value,
        mecanicoId: document.getElementById('fOsMec').value,
        auxiliares: aux,
        status: st,
        horarioChegada: document.getElementById('fOsCheg').value,
        previsaoEntrega: document.getElementById('fOsPrev').value,
        horarioSaida: saida,
        problema: document.getElementById('fOsProb').value.trim(),
        diagnostico: document.getElementById('fOsDiag').value.trim(),
        solucao: document.getElementById('fOsSol').value.trim(),
        valorTotal: total,
        valorPecas: pecas,
        outrosCustos: outros,
        valorLucro: lucro,
        obsInternas: obsInt,
        criadoEm: item ? item.criadoEm : new Date().toISOString().slice(0, 10)
      };

      if (item) {
        var idx = state.ordens.findIndex(function (x) { return x.id === item.id; });
        state.ordens[idx] = data;
      } else {
        state.ordens.unshift(data);
        // Também garante registro no pátio se não entregue
        if (st !== 'Entregue') {
          state.patio.unshift({
            id: uid('pat'),
            clienteId: data.clienteId,
            veiculoId: data.veiculoId,
            osId: data.id,
            mecanicoId: data.mecanicoId,
            horarioChegada: data.horarioChegada,
            previsaoEntrega: data.previsaoEntrega,
            horarioSaida: '',
            etapa: st === 'Em Análise' ? 'Aguardando diagnóstico' : (st === 'Aguardando Peça' ? 'Aguardando peça' : 'Em execução'),
            observacoes: data.problema
          });
        }
      }

      // Sincroniza registro de pátio vinculado se existir
      var patIdx = state.patio.findIndex(function (p) { return p.osId === data.id; });
      if (patIdx >= 0) {
        state.patio[patIdx].horarioChegada = data.horarioChegada;
        state.patio[patIdx].previsaoEntrega = data.previsaoEntrega;
        state.patio[patIdx].horarioSaida = data.horarioSaida;
        if (st === 'Entregue') state.patio[patIdx].etapa = 'Entregue';
        else if (st === 'Concluída') state.patio[patIdx].etapa = 'Pronto para entrega';
      }

      saveState();
      closeModal();
      render();
      showToast('Ordem de Serviço salva!', 'success');
    };
  }

  function openMecanicoModal(id) {
    var item = id ? getMecanico(id) : null;
    openModal(item ? 'Editar Membro da Equipe' : 'Novo Membro da Equipe', [
      '<form id="formMec">',
      '  <div class="form-grid">',
      '    <div class="form-field full"><label>Nome *</label><input class="input" id="fMecNome" value="' + esc(item ? item.nome : '') + '" required /></div>',
      '    <div class="form-field"><label>Cargo / Especialidade *</label><input class="input" id="fMecCargo" value="' + esc(item ? item.cargo : '') + '" required /></div>',
      '    <div class="form-field"><label>Telefone</label><input class="input" id="fMecTel" value="' + esc(item ? item.telefone : '') + '" /></div>',
      '  </div>',
      '  <div class="modal-footer"><button type="button" class="btn" onclick="closeModal()">Cancelar</button><button type="submit" class="btn btn-primary">Salvar</button></div>',
      '</form>'
    ].join(''));
    document.getElementById('formMec').onsubmit = function (e) {
      e.preventDefault();
      var data = {
        id: item ? item.id : uid('mec'),
        nome: document.getElementById('fMecNome').value.trim(),
        cargo: document.getElementById('fMecCargo').value.trim(),
        telefone: document.getElementById('fMecTel').value.trim(),
        ativo: true
      };
      if (item) {
        var idx = state.equipe.findIndex(function (x) { return x.id === item.id; });
        state.equipe[idx] = data;
      } else {
        state.equipe.push(data);
      }
      saveState();
      closeModal();
      render();
      showToast('Equipe atualizada!', 'success');
    };
  }

  // ==================== PDF PREVIEW & DOWNLOAD ====================
  function buildPdfPayload(docType, recordId) {
    var rec = docType === 'os'
      ? state.ordens.find(function (o) { return o.id === recordId; })
      : state.orcamentos.find(function (o) { return o.id === recordId; });
    if (!rec) return null;
    var cli = getCliente(rec.clienteId) || {};
    var vei = getVeiculo(rec.veiculoId) || {};
    var mec = getMecanico(rec.mecanicoId) || {};
    var pat = docType === 'os' ? state.patio.find(function (p) { return p.osId === rec.id; }) : null;

    var cheg = rec.horarioChegada || (pat ? pat.horarioChegada : '');
    var prev = rec.previsaoEntrega || (pat ? pat.previsaoEntrega : '');
    var saida = rec.horarioSaida || (pat ? pat.horarioSaida : '');

    return {
      oficina: state.oficina,
      cliente: cli,
      veiculo: vei,
      record: rec,
      dataEmissao: fmtDateTime(new Date().toISOString()),
      timing: {
        chegada: cheg ? fmtDateTime(cheg) : fmtDate(rec.data),
        permanencia: cheg ? calcDurationText(cheg, saida) : '-',
        previsao: prev ? fmtDateTime(prev) : (rec.validade || '-')
      },
      equipe: {
        mecanicoNome: mec.nome || 'Equipe Técnica',
        mecanicoCargo: mec.cargo || '-',
        auxiliares: rec.auxiliares || ''
      }
    };
  }

  function previewDoc(docType, audience, recordId) {
    if (audience === 'equipe' && !ui.companyUnlocked) {
      promptUnlockCompany(function () { previewDoc(docType, 'equipe', recordId); });
      return;
    }
    var payload = buildPdfPayload(docType, recordId);
    if (!payload) return;
    var previewHtml = window.OficinaPDF.buildPrintableHTML(docType, audience, payload);
    var title = (docType === 'os' ? 'Ordem de Serviço ' : 'Orçamento ') + payload.record.codigo + (audience === 'equipe' ? ' — Via Equipe (Restrita)' : ' — Via Cliente');

    openModal(title, [
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:14px;flex-wrap:wrap;background:#fafafa;padding:10px 12px;border-radius:8px;border:1px solid #e4e4e7;">',
      '  <span style="font-size:12.5px;color:#3f3f46;">' + (audience === 'equipe' ? '📋 Contém dados do cliente, equipe, valor das peças e lucro.' : '👤 Contém apenas informações do cliente: problema, diagnóstico, solução e valor total.') + '</span>',
      '  <div class="filter-group">',
      '    <button class="btn btn-primary" id="btnDownloadDirectPdf">⬇ Baixar PDF (.pdf)</button>',
      '    <button class="btn" id="btnBrowserPrintPdf">🖨 Imprimir / Salvar PDF</button>',
      '  </div>',
      '</div>',
      '<div style="border:1px solid #d4d4d8;border-radius:10px;padding:16px;background:#fff;">' + previewHtml + '</div>'
    ].join(''), true);

    document.getElementById('btnDownloadDirectPdf').onclick = function () {
      window.OficinaPDF.generateDocumentPDF(docType, audience, payload);
      showToast('Arquivo PDF baixado com sucesso!', 'success');
    };
    document.getElementById('btnBrowserPrintPdf').onclick = function () {
      document.getElementById('printSheet').innerHTML = previewHtml;
      window.print();
    };
  }

  // ==================== GLOBAL ACTIONS ====================
  window.appActions = {
    go: function (view) { setView(view); },
    toggleCompany: toggleCompanyMode,
    openClienteHub: function (id) { setView('cliente-hub', id); },
    setHubTab: function (tab, shouldScroll) {
      ui.hubTab = tab || 'os';
      render();
      if (shouldScroll) {
        var el = document.getElementById('clienteHubDetailsCard');
        if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    openClienteModal: openClienteModal,
    openVeiculoModal: openVeiculoModal,
    openAgendamentoModal: openAgendamentoModal,
    openCheckinModal: openCheckinModal,
    openOrcamentoModal: openOrcamentoModal,
    openModeloOrcamentoModal: openModeloOrcamentoModal,
    newOrcamentoFromModelo: function (modId) { openOrcamentoModal(null, null, modId); },
    deleteModeloOrcamento: function (id) {
      if (!confirm('Excluir este modelo pré-definido?')) return;
      state.modelosOrcamento = (state.modelosOrcamento || []).filter(function (m) { return m.id !== id; });
      saveState(); render(); showToast('Modelo removido.');
    },
    openOSModal: openOSModal,
    openMecanicoModal: openMecanicoModal,
    previewDoc: previewDoc,
    handleTeamPdf: function (docType, id) { previewDoc(docType, 'equipe', id); },
    unlockThenReopen: function (kind, id) {
      closeModal();
      promptUnlockCompany(function () {
        if (kind === 'os') openOSModal(id || null);
        if (kind === 'orcamento') openOrcamentoModal(id || null);
      });
    },
    setAgendaFilter: function (v) { ui.filterAgendaStatus = v; render(); },
    setOSFilter: function (v) { ui.filterOSStatus = v; render(); },
    setOrcFilter: function (v) { ui.filterOrcStatus = v; render(); },

    checkinFromAgenda: function (agId) {
      var ag = state.agendamentos.find(function (a) { return a.id === agId; });
      if (!ag) return;
      ag.status = 'Chegou / No Pátio';
      var now = new Date();
      var prev = new Date(now.getTime() + (Number(ag.previsaoHoras) || 3) * 3600 * 1000);
      state.patio.unshift({
        id: uid('pat'),
        clienteId: ag.clienteId,
        veiculoId: ag.veiculoId,
        osId: '',
        mecanicoId: ag.mecanicoId,
        horarioChegada: toLocalInputValue(now),
        previsaoEntrega: toLocalInputValue(prev),
        horarioSaida: '',
        etapa: 'Aguardando diagnóstico',
        observacoes: ag.servico
      });
      saveState();
      setView('patio');
      showToast('Check-in realizado! Veículo enviado ao Pátio.', 'success');
    },

    changePatioStage: function (patId, etapa) {
      var p = state.patio.find(function (x) { return x.id === patId; });
      if (!p) return;
      p.etapa = etapa;
      if (etapa === 'Entregue') p.horarioSaida = toLocalInputValue(new Date());
      else p.horarioSaida = '';
      if (p.osId) {
        var os = state.ordens.find(function (o) { return o.id === p.osId; });
        if (os && etapa === 'Entregue') {
          os.status = 'Entregue';
          os.horarioSaida = p.horarioSaida;
        }
      }
      saveState();
      render();
      showToast('Etapa atualizada para ' + etapa, 'success');
    },

    marcarEntreguePatio: function (patId) {
      window.appActions.changePatioStage(patId, 'Entregue');
    },

    openOSFromPatio: function (patId) {
      var p = state.patio.find(function (x) { return x.id === patId; });
      if (!p) return;
      var newOs = {
        id: uid('os'),
        codigo: nextCode('OS', state.ordens),
        clienteId: p.clienteId,
        veiculoId: p.veiculoId,
        mecanicoId: p.mecanicoId,
        auxiliares: '',
        status: 'Aberta',
        horarioChegada: p.horarioChegada,
        previsaoEntrega: p.previsaoEntrega,
        horarioSaida: '',
        problema: p.observacoes || 'Verificação geral solicitada na entrada.',
        diagnostico: '',
        solucao: '',
        valorTotal: 0,
        valorPecas: 0,
        outrosCustos: 0,
        valorLucro: 0,
        obsInternas: '',
        criadoEm: new Date().toISOString().slice(0, 10)
      };
      state.ordens.unshift(newOs);
      p.osId = newOs.id;
      saveState();
      render();
      openOSModal(newOs.id);
    },

    convertOrcToOS: function (orcId) {
      var orc = state.orcamentos.find(function (o) { return o.id === orcId; });
      if (!orc) return;
      orc.status = 'Aprovado';
      var now = new Date();
      var prev = new Date(now.getTime() + 4 * 3600 * 1000);
      var newOs = {
        id: uid('os'),
        codigo: nextCode('OS', state.ordens),
        clienteId: orc.clienteId,
        veiculoId: orc.veiculoId,
        mecanicoId: orc.mecanicoId,
        auxiliares: '',
        status: 'Aberta',
        horarioChegada: toLocalInputValue(now),
        previsaoEntrega: toLocalInputValue(prev),
        horarioSaida: '',
        problema: orc.problema,
        diagnostico: orc.diagnostico,
        solucao: orc.solucao,
        itens: Array.isArray(orc.itens) ? orc.itens.map(function (it) { return Object.assign({}, it); }) : [],
        formaPagamento: orc.formaPagamento || '',
        prazoExecucao: orc.prazoExecucao || '',
        garantia: orc.garantia || '',
        desconto: Number(orc.desconto) || 0,
        valorTotal: orc.valorTotal,
        valorPecas: orc.valorPecas,
        outrosCustos: orc.outrosCustos,
        valorLucro: orc.valorLucro,
        obsInternas: orc.obsInternas,
        criadoEm: new Date().toISOString().slice(0, 10)
      };
      state.ordens.unshift(newOs);
      state.patio.unshift({
        id: uid('pat'),
        clienteId: orc.clienteId,
        veiculoId: orc.veiculoId,
        osId: newOs.id,
        mecanicoId: orc.mecanicoId,
        horarioChegada: newOs.horarioChegada,
        previsaoEntrega: newOs.previsaoEntrega,
        horarioSaida: '',
        etapa: 'Em execução',
        observacoes: orc.problema
      });
      saveState();
      setView('os');
      showToast('Orçamento ' + orc.codigo + ' convertido em ' + newOs.codigo + '!', 'success');
    },

    deleteCliente: function (id) {
      if (!confirm('Excluir este cliente?')) return;
      state.clientes = state.clientes.filter(function (x) { return x.id !== id; });
      saveState(); render(); showToast('Cliente removido.');
    },
    deleteVeiculo: function (id) {
      if (!confirm('Excluir este veículo?')) return;
      state.veiculos = state.veiculos.filter(function (x) { return x.id !== id; });
      saveState(); render(); showToast('Veículo removido.');
    },
    deleteAgendamento: function (id) {
      if (!confirm('Excluir este agendamento?')) return;
      state.agendamentos = state.agendamentos.filter(function (x) { return x.id !== id; });
      saveState(); render(); showToast('Agendamento removido.');
    },
    deleteOrcamento: function (id) {
      if (!confirm('Excluir este orçamento?')) return;
      state.orcamentos = state.orcamentos.filter(function (x) { return x.id !== id; });
      saveState(); render(); showToast('Orçamento removido.');
    },
    deleteOS: function (id) {
      if (!confirm('Excluir esta Ordem de Serviço?')) return;
      state.ordens = state.ordens.filter(function (x) { return x.id !== id; });
      state.patio = state.patio.filter(function (p) { return p.osId !== id; });
      saveState(); render(); showToast('OS removida.');
    },
    deleteMecanico: function (id) {
      var alvo = getMecanico(id);
      if (!alvo) return;
      if (state.equipe.length <= 1) {
        showToast('É preciso manter pelo menos um mecânico na equipe.', 'warning');
        return;
      }
      var destino = state.equipe.filter(function (x) { return x.id !== id; })[0];
      var keys = ['agendamentos', 'patio', 'orcamentos', 'ordens', 'clientes', 'veiculos', 'modelosOrcamento'];
      var total = keys.reduce(function (acc, k) {
        return acc + (state[k] || []).filter(function (r) { return r && r.mecanicoId === id; }).length;
      }, 0);
      var msg = 'Remover ' + alvo.nome + ' da equipe?';
      if (total) msg += '\n\n' + total + ' registro(s) vinculados (clientes, veículos, OS, orçamentos...) serão transferidos para ' + destino.nome + '.';
      if (!confirm(msg)) return;
      keys.forEach(function (k) {
        (state[k] || []).forEach(function (r) { if (r && r.mecanicoId === id) r.mecanicoId = destino.id; });
      });
      state.equipe = state.equipe.filter(function (x) { return x.id !== id; });
      if (ui.activeMecanicoId === id) {
        ui.activeMecanicoId = 'ALL';
        try { localStorage.setItem(ACTIVE_MEC_KEY, 'ALL'); } catch (e) { /* ignore */ }
      }
      saveState(); render(); showToast('Membro removido.' + (total ? ' Registros transferidos para ' + destino.nome + '.' : ''));
    },

    selectMecanico: function (id) { setActiveMecanico(id); },
    openChangePinModal: function () { openChangePinModal(false); },
    dismissBackupAlert: function () { ui.backupAlertDismissed = true; render(); },

    supabaseUploadData: function () {
      if (!window.EliteSupabase || !window.EliteSupabase.isConfigured()) {
        showToast('Configure a URL e a Anon Key do Supabase primeiro.', 'error');
        return;
      }
      promptUnlockCompany(function () {
        showToast('Enviando dados para o Supabase...', '');
        window.EliteSupabase.syncUploadAll(state).then(function () {
          render();
          showToast('Dados sincronizados no Supabase com sucesso!', 'success');
        }).catch(function (err) {
          showToast(err.message || 'Erro ao enviar dados para o Supabase.', 'error');
        });
      });
    },

    supabaseDownloadData: function () {
      if (!window.EliteSupabase || !window.EliteSupabase.isConfigured()) {
        showToast('Configure a URL e a Anon Key do Supabase primeiro.', 'error');
        return;
      }
      promptUnlockCompany(function () {
        if (!confirm('Baixar os dados do Supabase e substituir os dados locais atuais? Uma cópia de segurança ficará salva no navegador.')) return;
        window.EliteSupabase.syncDownloadAll(state.oficina).then(function (nextState) {
          try { localStorage.setItem(STORAGE_KEY + '_anterior', JSON.stringify(state)); } catch (e) { /* ignore */ }
          ensureSecureOficina(nextState);
          state = nextState;
          if (ui.activeMecanicoId !== 'ALL' && !getMecanico(ui.activeMecanicoId)) ui.activeMecanicoId = 'ALL';
          saveState();
          render();
          showToast('Dados baixados do Supabase com sucesso!', 'success');
        }).catch(function (err) {
          showToast(err.message || 'Erro ao baixar dados do Supabase.', 'error');
        });
      });
    },

    supabaseUploadBackupFile: function () {
      if (!window.EliteSupabase || !window.EliteSupabase.isConfigured()) {
        showToast('Configure a URL e a Anon Key do Supabase primeiro.', 'error');
        return;
      }
      promptUnlockCompany(function () {
        var stamp = toLocalInputValue(new Date()).replace(/[:T]/g, '-').slice(0, 16);
        var path = 'backups/elitecar-backup-' + stamp + '.json';
        var payload = JSON.stringify(state, null, 2);
        window.EliteSupabase.uploadFile(path, payload, 'application/json').then(function () {
          state.meta = state.meta || {};
          state.meta.lastBackupAt = new Date().toISOString();
          saveState();
          render();
          showToast('Backup enviado para o bucket "' + window.EliteSupabase.BUCKET + '" (' + path + ')!', 'success');
        }).catch(function (err) {
          showToast(err.message || 'Erro ao enviar backup para o Storage.', 'error');
        });
      });
    },

    supabaseUploadCustomFile: function (input) {
      var file = input.files && input.files[0];
      input.value = '';
      if (!file) return;
      if (!window.EliteSupabase || !window.EliteSupabase.isConfigured()) {
        showToast('Configure a URL e a Anon Key do Supabase primeiro.', 'error');
        return;
      }
      promptUnlockCompany(function () {
        var safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        var path = 'arquivos/' + Date.now() + '-' + safeName;
        window.EliteSupabase.uploadFile(path, file, file.type || 'application/octet-stream').then(function () {
          showToast('Arquivo enviado para o Storage: ' + path, 'success');
        }).catch(function (err) {
          showToast(err.message || 'Erro ao subir arquivo para o Storage.', 'error');
        });
      });
    },

    logoutSupabase: function () {
      if (!confirm('Deseja sair da conta? Será necessário fazer login novamente para acessar o sistema.')) return;
      if (window.EliteSupabase) {
        window.EliteSupabase.signOut().then(function () {
          initAuthGate();
        });
      }
    },

    exportBackup: function () {
      promptUnlockCompany(function () {
        state.meta = state.meta || {};
        state.meta.lastBackupAt = new Date().toISOString();
        saveState();
        var blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'elitecar-backup-' + toLocalInputValue(new Date()).slice(0, 10) + '.json';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
        render();
        showToast('Backup baixado! Guarde o arquivo em um local seguro.', 'success');
      });
    },
    importBackup: function (input) {
      var file = input.files && input.files[0];
      input.value = '';
      if (!file) return;
      promptUnlockCompany(function () {
        var reader = new FileReader();
        reader.onload = function () {
          try {
            var parsed = JSON.parse(reader.result);
            if (!parsed || !parsed.clientes || !parsed.ordens) throw new Error('Formato inválido');
            ['clientes', 'veiculos', 'agendamentos', 'patio', 'orcamentos', 'ordens', 'equipe'].forEach(function (k) {
              if (!Array.isArray(parsed[k])) parsed[k] = [];
            });
            if (!Array.isArray(parsed.modelosOrcamento)) parsed.modelosOrcamento = [];
            if (!confirm('Restaurar este backup? Os dados atuais serão substituídos (uma cópia de segurança dos dados atuais é guardada no navegador).')) return;
            try { localStorage.setItem(STORAGE_KEY + '_anterior', JSON.stringify(state)); } catch (e) { /* ignore */ }
            ensureSecureOficina(parsed);
            state = parsed;
            if (ui.activeMecanicoId !== 'ALL' && !getMecanico(ui.activeMecanicoId)) ui.activeMecanicoId = 'ALL';
            saveState();
            render();
            showToast('Backup restaurado com sucesso!', 'success');
          } catch (err) {
            showToast('Arquivo de backup inválido.', 'error');
          }
        };
        reader.readAsText(file);
      });
    },
    resetDemo: function () {
      promptUnlockCompany(function () {
        if (!confirm('Restaurar dados iniciais de demonstração? Os dados atuais serão substituídos (uma cópia de segurança é guardada no navegador).')) return;
        try { localStorage.setItem(STORAGE_KEY + '_anterior', JSON.stringify(state)); } catch (e) { /* ignore */ }
        var old = state.oficina || {};
        state = createSeedState();
        // mantém o PIN atual: restaurar a demonstração não pode voltar ao PIN padrão
        if (old.pinHash && old.pinSalt) {
          state.oficina.pinHash = old.pinHash;
          state.oficina.pinSalt = old.pinSalt;
          state.oficina.pinPadrao = !!old.pinPadrao;
        }
        if (ui.activeMecanicoId !== 'ALL' && !getMecanico(ui.activeMecanicoId)) ui.activeMecanicoId = 'ALL';
        saveState();
        render();
        showToast('Dados de demonstração restaurados!', 'success');
      });
    }
  };

  // ==================== EVENTOS GLOBAIS & TIMERS ====================
  function setupEvents() {
    document.querySelectorAll('.nav-item, .pill-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setView(btn.getAttribute('data-view'));
        document.getElementById('sidebar').classList.remove('mobile-open');
      });
    });

    document.getElementById('btnToggleSidebar').addEventListener('click', function () {
      var sb = document.getElementById('sidebar');
      if (window.innerWidth <= 760) sb.classList.toggle('mobile-open');
      else sb.classList.toggle('collapsed');
    });

    var topMecSel = document.getElementById('topbarMechanicSelect');
    if (topMecSel) topMecSel.addEventListener('change', function () { setActiveMecanico(topMecSel.value); });

    document.getElementById('btnCompanyMode').addEventListener('click', toggleCompanyMode);
    document.getElementById('btnToggleCompanySidebar').addEventListener('click', toggleCompanyMode);
    document.getElementById('btnGoPatio').addEventListener('click', function () { setView('patio'); });
    document.getElementById('btnTopConfig').addEventListener('click', function () { setView('configuracoes'); });

    document.getElementById('modalClose').addEventListener('click', closeModal);
    document.getElementById('modalBackdrop').addEventListener('click', function (e) {
      if (e.target === this) closeModal();
    });

    // Quick add (+)
    var btnQA = document.getElementById('btnQuickAdd');
    var menuQA = document.getElementById('quickAddMenu');
    btnQA.addEventListener('click', function (e) {
      e.stopPropagation();
      menuQA.classList.toggle('hidden');
    });
    menuQA.addEventListener('click', function (e) {
      var act = e.target.getAttribute('data-action');
      menuQA.classList.add('hidden');
      if (act === 'new-cliente') openClienteModal();
      else if (act === 'new-veiculo') openVeiculoModal();
      else if (act === 'new-agendamento') openAgendamentoModal();
      else if (act === 'new-checkin') openCheckinModal();
      else if (act === 'new-orcamento') openOrcamentoModal();
      else if (act === 'new-os') openOSModal();
    });

    // Busca Global
    var searchInput = document.getElementById('globalSearchInput');
    var searchDrop = document.getElementById('searchResultsDropdown');
    searchInput.addEventListener('input', function () {
      var q = searchInput.value.trim().toLowerCase();
      if (!q) {
        searchDrop.classList.add('hidden');
        return;
      }
      var results = [];
      state.clientes.forEach(function (c) {
        if ((c.nome + ' ' + c.telefone + ' ' + c.documento).toLowerCase().indexOf(q) >= 0) {
          results.push({ type: 'Cliente', title: c.nome, sub: c.telefone, fn: function () { setView('cliente-hub', c.id); } });
        }
      });
      state.veiculos.forEach(function (v) {
        if ((v.placa + ' ' + v.marca + ' ' + v.modelo).toLowerCase().indexOf(q) >= 0) {
          results.push({ type: 'Veículo', title: v.marca + ' ' + v.modelo + ' (' + v.placa + ')', sub: (getCliente(v.clienteId) || {}).nome || '', fn: function () { setView('veiculos'); } });
        }
      });
      state.ordens.forEach(function (o) {
        if ((o.codigo + ' ' + o.problema + ' ' + o.solucao).toLowerCase().indexOf(q) >= 0) {
          results.push({ type: 'OS', title: o.codigo + ' — ' + (o.problema || '').slice(0, 40), sub: o.status, fn: function () { setView('os'); openOSModal(o.id); } });
        }
      });
      state.orcamentos.forEach(function (o) {
        if ((o.codigo + ' ' + o.problema).toLowerCase().indexOf(q) >= 0) {
          results.push({ type: 'Orçamento', title: o.codigo + ' — ' + (o.problema || '').slice(0, 40), sub: o.status, fn: function () { setView('orcamentos'); openOrcamentoModal(o.id); } });
        }
      });

      if (!results.length) {
        searchDrop.innerHTML = '<div style="padding:10px;color:#71717a;font-size:12.5px;">Nenhum resultado encontrado.</div>';
      } else {
        searchDrop.innerHTML = results.slice(0, 8).map(function (r, idx) {
          return '<div class="search-result-item" data-sidx="' + idx + '"><div><strong>' + esc(r.title) + '</strong><div style="font-size:11.5px;color:#71717a;">' + esc(r.sub) + '</div></div><span class="badge badge-blue">' + esc(r.type) + '</span></div>';
        }).join('');
        searchDrop.querySelectorAll('.search-result-item').forEach(function (el) {
          el.onclick = function () {
            var idx = parseInt(el.getAttribute('data-sidx'), 10);
            searchDrop.classList.add('hidden');
            searchInput.value = '';
            results[idx].fn();
          };
        });
      }
      searchDrop.classList.remove('hidden');
    });

    document.addEventListener('click', function (e) {
      if (!menuQA.contains(e.target) && e.target !== btnQA) menuQA.classList.add('hidden');
      if (!searchDrop.contains(e.target) && e.target !== searchInput) searchDrop.classList.add('hidden');
    });

    // Bloqueio automático do Modo Empresa por inatividade
    ['click', 'keydown', 'touchstart', 'mousemove'].forEach(function (evt) {
      document.addEventListener(evt, touchActivity, { passive: true });
    });
    setInterval(function () {
      if (ui.companyUnlocked && Date.now() - ui.lastActivity > AUTO_LOCK_MS) {
        lockCompanyMode('Modo Empresa bloqueado automaticamente por inatividade.');
      }
    }, 10000);

    // Pede ao navegador para não apagar os dados salvos por falta de espaço
    try {
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
    } catch (e) { /* ignore */ }

    // Atualiza cronômetros de permanência na oficina a cada 1 segundo
    setInterval(function () {
      document.querySelectorAll('[data-live-start]').forEach(function (el) {
        var st = el.getAttribute('data-live-start');
        var en = el.getAttribute('data-live-end');
        if (st && !en) {
          el.textContent = calcDurationText(st, '');
        }
      });
    }, 1000);
  }

  function initAuthGate() {
    var gate = document.getElementById('authGate');
    var shell = document.getElementById('appShell');
    if (!gate || !shell || !window.EliteSupabase) {
      render();
      return;
    }

    if (window.EliteSupabase.isAuthenticated()) {
      gate.classList.add('hidden');
      shell.classList.remove('hidden');
      render();
      return;
    }

    shell.classList.add('hidden');
    gate.classList.remove('hidden');

    var isSignUp = false;
    var form = document.getElementById('authForm');
    var titleEl = document.getElementById('authTitle');
    var subEl = document.getElementById('authSub');
    var submitBtn = document.getElementById('authSubmitBtn');
    var toggleBtn = document.getElementById('authToggleMode');
    var errEl = document.getElementById('authError');
    var infoEl = document.getElementById('authInfo');

    function showAuthErr(msg) {
      infoEl.classList.add('hidden');
      errEl.textContent = msg;
      errEl.classList.remove('hidden');
    }

    function showAuthInfo(msg) {
      errEl.classList.add('hidden');
      infoEl.textContent = msg;
      infoEl.classList.remove('hidden');
    }

    function updateAuthModeUI() {
      errEl.classList.add('hidden');
      infoEl.classList.add('hidden');
      if (isSignUp) {
        titleEl.textContent = 'Criar Acesso';
        subEl.textContent = 'Cadastre seu e-mail e senha para acessar o Elite Car.';
        submitBtn.textContent = 'Criar conta';
        toggleBtn.textContent = 'Já tem conta? Fazer login';
      } else {
        titleEl.textContent = 'Entrar no Sistema';
        subEl.textContent = 'Acesse com seu e-mail e senha cadastrados no Supabase.';
        submitBtn.textContent = 'Entrar';
        toggleBtn.textContent = 'Não tem conta? Criar acesso';
      }
    }

    toggleBtn.onclick = function () {
      isSignUp = !isSignUp;
      updateAuthModeUI();
    };

    form.onsubmit = function (e) {
      e.preventDefault();
      var email = document.getElementById('authEmail').value.trim();
      var password = document.getElementById('authPassword').value;
      errEl.classList.add('hidden');
      infoEl.classList.add('hidden');
      submitBtn.disabled = true;
      submitBtn.textContent = isSignUp ? 'Criando...' : 'Entrando...';

      var req = isSignUp
        ? window.EliteSupabase.signUp(email, password)
        : window.EliteSupabase.signIn(email, password);

      req.then(function (data) {
        submitBtn.disabled = false;
        updateAuthModeUI();
        if (isSignUp && (!data || !data.access_token)) {
          showAuthInfo('Conta criada! Verifique seu e-mail para confirmar o cadastro e depois faça login.');
          isSignUp = false;
          titleEl.textContent = 'Entrar no Sistema';
          subEl.textContent = 'Acesse com seu e-mail e senha cadastrados no Supabase.';
          submitBtn.textContent = 'Entrar';
          toggleBtn.textContent = 'Não tem conta? Criar acesso';
          return;
        }
        gate.classList.add('hidden');
        shell.classList.remove('hidden');
        render();
        showToast('Bem-vindo ao Elite Car!', 'success');
      }).catch(function (err) {
        submitBtn.disabled = false;
        updateAuthModeUI();
        showAuthErr(err.message || 'Não foi possível autenticar.');
      });
    };
  }

  setupEvents();
  initAuthGate();
})();
