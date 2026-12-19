/* ============================================================================
 * Elite Car — Cliente Supabase (REST + Storage) sem dependências externas
 * ============================================================================ */
(function () {
  'use strict';

  var SUPABASE_CFG_KEY = 'oficina_pro_supabase_cfg';
  var SUPABASE_AUTH_KEY = 'oficina_pro_supabase_auth';
  var BUCKET = 'oficina-arquivos';
  var DEFAULT_URL = 'https://frxszyqcnrelahxoagdp.supabase.co';
  var DEFAULT_KEY = 'sb_publishable_3Q7TBSHOSAS42jY2DZHVOA_tnxWnSlG';

  function getConfig() {
    var cfg = { url: DEFAULT_URL, anonKey: DEFAULT_KEY, lastSyncAt: '' };
    try {
      var raw = localStorage.getItem(SUPABASE_CFG_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          cfg.url = String(parsed.url || '').trim().replace(/\/+$/, '');
          cfg.anonKey = String(parsed.anonKey || '').trim();
          cfg.lastSyncAt = String(parsed.lastSyncAt || '');
        }
      }
    } catch (e) { /* ignore */ }
    if (window.ELITE_CAR_SUPABASE && typeof window.ELITE_CAR_SUPABASE === 'object') {
      if (!cfg.url && window.ELITE_CAR_SUPABASE.url) cfg.url = String(window.ELITE_CAR_SUPABASE.url).trim().replace(/\/+$/, '');
      if (!cfg.anonKey && window.ELITE_CAR_SUPABASE.anonKey) cfg.anonKey = String(window.ELITE_CAR_SUPABASE.anonKey).trim();
    }
    return cfg;
  }

  function saveConfig(url, anonKey, lastSyncAt) {
    var prev = getConfig();
    var next = {
      url: String(url != null ? url : prev.url).trim().replace(/\/+$/, ''),
      anonKey: String(anonKey != null ? anonKey : prev.anonKey).trim(),
      lastSyncAt: lastSyncAt != null ? String(lastSyncAt) : prev.lastSyncAt
    };
    try {
      localStorage.setItem(SUPABASE_CFG_KEY, JSON.stringify(next));
    } catch (e) { /* ignore */ }
    return next;
  }

  function isConfigured() {
    var c = getConfig();
    return !!(c.url && c.anonKey);
  }

  function getSession() {
    try {
      var raw = localStorage.getItem(SUPABASE_AUTH_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      return parsed && parsed.access_token ? parsed : null;
    } catch (e) {
      return null;
    }
  }

  function saveSession(session) {
    try {
      if (!session) {
        localStorage.removeItem(SUPABASE_AUTH_KEY);
        return null;
      }
      var stored = {
        access_token: session.access_token || '',
        refresh_token: session.refresh_token || '',
        expires_at: session.expires_at || (session.expires_in ? Math.floor(Date.now() / 1000) + Number(session.expires_in) : 0),
        user: session.user || null
      };
      localStorage.setItem(SUPABASE_AUTH_KEY, JSON.stringify(stored));
      return stored;
    } catch (e) {
      return null;
    }
  }

  function isAuthenticated() {
    var s = getSession();
    return !!(s && s.access_token);
  }

  function headers(extra) {
    var c = getConfig();
    var s = getSession();
    var h = {
      apikey: c.anonKey
    };
    if (s && s.access_token) {
      h.Authorization = 'Bearer ' + s.access_token;
    } else if (c.anonKey && c.anonKey.indexOf('eyJ') === 0) {
      h.Authorization = 'Bearer ' + c.anonKey;
    }
    if (extra) {
      Object.keys(extra).forEach(function (k) { h[k] = extra[k]; });
    }
    return h;
  }

  function refreshSession() {
    var c = getConfig();
    var s = getSession();
    if (!c.url || !c.anonKey || !s || !s.refresh_token) {
      return Promise.reject(new Error('Sessão expirada. Faça login novamente.'));
    }
    return fetch(c.url + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: {
        apikey: c.anonKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ refresh_token: s.refresh_token })
    }).then(function (res) {
      if (!res.ok) {
        saveSession(null);
        throw new Error('Sessão expirada. Faça login novamente.');
      }
      return res.json();
    }).then(function (data) {
      return saveSession(data);
    });
  }

  function signIn(email, password) {
    var c = getConfig();
    if (!c.url || !c.anonKey) {
      return Promise.reject(new Error('Supabase não configurado.'));
    }
    return fetch(c.url + '/auth/v1/token?grant_type=password', {
      method: 'POST',
      headers: {
        apikey: c.anonKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ email: String(email || '').trim(), password: String(password || '') })
    }).then(function (res) {
      return res.json().then(function (data) {
        if (!res.ok) {
          throw new Error(data.error_description || data.msg || data.message || 'E-mail ou senha inválidos.');
        }
        return saveSession(data);
      });
    });
  }

  function signUp(email, password) {
    var c = getConfig();
    if (!c.url || !c.anonKey) {
      return Promise.reject(new Error('Supabase não configurado.'));
    }
    return fetch(c.url + '/auth/v1/signup', {
      method: 'POST',
      headers: {
        apikey: c.anonKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ email: String(email || '').trim(), password: String(password || '') })
    }).then(function (res) {
      return res.json().then(function (data) {
        if (!res.ok) {
          throw new Error(data.error_description || data.msg || data.message || 'Não foi possível criar a conta.');
        }
        if (data && data.access_token) {
          saveSession(data);
        }
        return data;
      });
    });
  }

  function signOut() {
    var c = getConfig();
    var s = getSession();
    saveSession(null);
    if (!c.url || !c.anonKey || !s || !s.access_token) return Promise.resolve();
    return fetch(c.url + '/auth/v1/logout', {
      method: 'POST',
      headers: {
        apikey: c.anonKey,
        Authorization: 'Bearer ' + s.access_token
      }
    }).catch(function () { /* ignore */ });
  }

  function apiFetch(path, options, _retried) {
    var c = getConfig();
    if (!c.url || !c.anonKey) {
      return Promise.reject(new Error('Configure a URL e a Anon Key do Supabase primeiro.'));
    }
    return fetch(c.url + path, options).then(function (res) {
      if (res.status === 401 && !_retried && getSession()) {
        return refreshSession().then(function () {
          var nextOpts = Object.assign({}, options || {});
          nextOpts.headers = headers(nextOpts.headers ? Object.assign({}, nextOpts.headers) : null);
          if (nextOpts.headers && getSession()) {
            nextOpts.headers.Authorization = 'Bearer ' + getSession().access_token;
          }
          return apiFetch(path, nextOpts, true);
        });
      }
      if (!res.ok) {
        return res.text().then(function (txt) {
          var msg = txt;
          try {
            var j = JSON.parse(txt);
            msg = j.message || j.error || j.hint || txt;
          } catch (e) { /* keep text */ }
          throw new Error('Supabase (' + res.status + '): ' + msg);
        });
      }
      var ct = res.headers.get('content-type') || '';
      if (ct.indexOf('application/json') >= 0) return res.json();
      return res.text();
    });
  }

  function testConnection() {
    return apiFetch('/rest/v1/oficina_config?select=id&limit=1', {
      method: 'GET',
      headers: headers()
    });
  }

  function upsertTable(table, rows) {
    if (!rows || !rows.length) return Promise.resolve([]);
    return apiFetch('/rest/v1/' + table + '?on_conflict=id', {
      method: 'POST',
      headers: headers({
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal'
      }),
      body: JSON.stringify(rows)
    });
  }

  function selectAll(table) {
    return apiFetch('/rest/v1/' + table + '?select=*', {
      method: 'GET',
      headers: headers()
    });
  }

  // ==================== MAPEAMENTOS STATE <-> POSTGRES ====================
  function mapStateToRows(state) {
    var ofi = state.oficina || {};
    return {
      oficina_config: [{
        id: 'default',
        nome: ofi.nome || 'Elite Car',
        cnpj: ofi.cnpj || '',
        telefone: ofi.telefone || '',
        endereco: ofi.endereco || '',
        operador: ofi.operador || '',
        meta: state.meta || {},
        updated_at: new Date().toISOString()
      }],
      equipe: (state.equipe || []).map(function (m) {
        return {
          id: m.id,
          nome: m.nome || '',
          cargo: m.cargo || '',
          telefone: m.telefone || '',
          ativo: m.ativo !== false
        };
      }),
      clientes: (state.clientes || []).map(function (c) {
        return {
          id: c.id,
          mecanico_id: c.mecanicoId || null,
          nome: c.nome || '',
          telefone: c.telefone || '',
          email: c.email || '',
          documento: c.documento || '',
          endereco: c.endereco || '',
          criado_em: c.criadoEm || '',
          observacoes: c.observacoes || ''
        };
      }),
      veiculos: (state.veiculos || []).map(function (v) {
        return {
          id: v.id,
          cliente_id: v.clienteId,
          mecanico_id: v.mecanicoId || null,
          placa: v.placa || '',
          marca: v.marca || '',
          modelo: v.modelo || '',
          ano: String(v.ano || ''),
          cor: v.cor || '',
          combustivel: v.combustivel || '',
          km: String(v.km || ''),
          obs: v.obs || ''
        };
      }),
      agendamentos: (state.agendamentos || []).map(function (a) {
        return {
          id: a.id,
          cliente_id: a.clienteId || null,
          veiculo_id: a.veiculoId || null,
          mecanico_id: a.mecanicoId || null,
          data: a.data || '',
          hora: a.hora || '',
          servico: a.servico || '',
          previsao_horas: Number(a.previsaoHoras) || 2,
          status: a.status || 'Agendado',
          obs: a.obs || ''
        };
      }),
      modelos_orcamento: (state.modelosOrcamento || []).map(function (m) {
        return {
          id: m.id,
          nome: m.nome || '',
          mecanico_id: m.mecanicoId || null,
          problema: m.problema || '',
          diagnostico: m.diagnostico || '',
          solucao: m.solucao || '',
          forma_pagamento: m.formaPagamento || '',
          prazo_execucao: m.prazoExecucao || '',
          garantia: m.garantia || '',
          validade: m.validade || '',
          desconto: Number(m.desconto) || 0,
          valor_pecas: Number(m.valorPecas) || 0,
          outros_custos: Number(m.outrosCustos) || 0,
          valor_total: Number(m.valorTotal) || 0,
          valor_lucro: Number(m.valorLucro) || 0,
          itens: Array.isArray(m.itens) ? m.itens : []
        };
      }),
      orcamentos: (state.orcamentos || []).map(function (o) {
        return {
          id: o.id,
          codigo: o.codigo || '',
          cliente_id: o.clienteId || null,
          veiculo_id: o.veiculoId || null,
          mecanico_id: o.mecanicoId || null,
          data: o.data || '',
          validade: o.validade || '',
          forma_pagamento: o.formaPagamento || '',
          prazo_execucao: o.prazoExecucao || '',
          garantia: o.garantia || '',
          desconto: Number(o.desconto) || 0,
          status: o.status || 'Rascunho',
          problema: o.problema || '',
          diagnostico: o.diagnostico || '',
          solucao: o.solucao || '',
          itens: Array.isArray(o.itens) ? o.itens : [],
          valor_total: Number(o.valorTotal) || 0,
          valor_pecas: Number(o.valorPecas) || 0,
          outros_custos: Number(o.outrosCustos) || 0,
          valor_lucro: Number(o.valorLucro) || 0,
          obs_internas: o.obsInternas || ''
        };
      }),
      ordens: (state.ordens || []).map(function (o) {
        return {
          id: o.id,
          codigo: o.codigo || '',
          orcamento_id: o.orcamentoId || null,
          cliente_id: o.clienteId || null,
          veiculo_id: o.veiculoId || null,
          mecanico_id: o.mecanicoId || null,
          auxiliares: o.auxiliares || '',
          status: o.status || 'Aberta',
          horario_chegada: o.horarioChegada || '',
          previsao_entrega: o.previsaoEntrega || '',
          horario_saida: o.horarioSaida || '',
          problema: o.problema || '',
          diagnostico: o.diagnostico || '',
          solucao: o.solucao || '',
          forma_pagamento: o.formaPagamento || '',
          prazo_execucao: o.prazoExecucao || '',
          garantia: o.garantia || '',
          desconto: Number(o.desconto) || 0,
          itens: Array.isArray(o.itens) ? o.itens : [],
          valor_total: Number(o.valorTotal) || 0,
          valor_pecas: Number(o.valorPecas) || 0,
          outros_custos: Number(o.outrosCustos) || 0,
          valor_lucro: Number(o.valorLucro) || 0,
          obs_internas: o.obsInternas || '',
          criado_em: o.criadoEm || ''
        };
      }),
      patio: (state.patio || []).map(function (p) {
        return {
          id: p.id,
          cliente_id: p.clienteId || null,
          veiculo_id: p.veiculoId || null,
          os_id: p.osId || null,
          mecanico_id: p.mecanicoId || null,
          horario_chegada: p.horarioChegada || '',
          previsao_entrega: p.previsaoEntrega || '',
          horario_saida: p.horarioSaida || '',
          etapa: p.etapa || 'Aguardando diagnóstico',
          observacoes: p.observacoes || ''
        };
      })
    };
  }

  function syncUploadAll(state) {
    var rows = mapStateToRows(state);
    return upsertTable('oficina_config', rows.oficina_config)
      .then(function () { return upsertTable('equipe', rows.equipe); })
      .then(function () { return upsertTable('clientes', rows.clientes); })
      .then(function () { return upsertTable('veiculos', rows.veiculos); })
      .then(function () { return upsertTable('agendamentos', rows.agendamentos); })
      .then(function () { return upsertTable('modelos_orcamento', rows.modelos_orcamento); })
      .then(function () { return upsertTable('orcamentos', rows.orcamentos); })
      .then(function () { return upsertTable('ordens', rows.ordens); })
      .then(function () { return upsertTable('patio', rows.patio); })
      .then(function () {
        var now = new Date().toISOString();
        saveConfig(null, null, now);
        return { syncedAt: now };
      });
  }

  function syncDownloadAll(currentOficina) {
    return Promise.all([
      selectAll('oficina_config'),
      selectAll('equipe'),
      selectAll('clientes'),
      selectAll('veiculos'),
      selectAll('agendamentos'),
      selectAll('modelos_orcamento'),
      selectAll('orcamentos'),
      selectAll('ordens'),
      selectAll('patio')
    ]).then(function (res) {
      var cfgRow = (res[0] && res[0][0]) || null;
      var baseOficina = currentOficina ? Object.assign({}, currentOficina) : {};
      if (cfgRow) {
        baseOficina.nome = cfgRow.nome || baseOficina.nome;
        baseOficina.cnpj = cfgRow.cnpj || baseOficina.cnpj || '';
        baseOficina.telefone = cfgRow.telefone || baseOficina.telefone || '';
        baseOficina.endereco = cfgRow.endereco || baseOficina.endereco || '';
        baseOficina.operador = cfgRow.operador || baseOficina.operador || '';
      }
      var nextState = {
        oficina: baseOficina,
        meta: (cfgRow && cfgRow.meta) || { lastBackupAt: '' },
        equipe: (res[1] || []).map(function (m) {
          return { id: m.id, nome: m.nome, cargo: m.cargo, telefone: m.telefone, ativo: m.ativo !== false };
        }),
        clientes: (res[2] || []).map(function (c) {
          return {
            id: c.id,
            mecanicoId: c.mecanico_id || '',
            nome: c.nome,
            telefone: c.telefone,
            email: c.email,
            documento: c.documento,
            endereco: c.endereco,
            criadoEm: c.criado_em,
            observacoes: c.observacoes
          };
        }),
        veiculos: (res[3] || []).map(function (v) {
          return {
            id: v.id,
            clienteId: v.cliente_id,
            mecanicoId: v.mecanico_id || '',
            placa: v.placa,
            marca: v.marca,
            modelo: v.modelo,
            ano: v.ano,
            cor: v.cor,
            combustivel: v.combustivel,
            km: v.km,
            obs: v.obs
          };
        }),
        agendamentos: (res[4] || []).map(function (a) {
          return {
            id: a.id,
            clienteId: a.cliente_id,
            veiculoId: a.veiculo_id,
            mecanicoId: a.mecanico_id || '',
            data: a.data,
            hora: a.hora,
            servico: a.servico,
            previsaoHoras: Number(a.previsao_horas) || 2,
            status: a.status,
            obs: a.obs
          };
        }),
        modelosOrcamento: (res[5] || []).map(function (m) {
          return {
            id: m.id,
            nome: m.nome,
            mecanicoId: m.mecanico_id || '',
            problema: m.problema,
            diagnostico: m.diagnostico,
            solucao: m.solucao,
            formaPagamento: m.forma_pagamento,
            prazoExecucao: m.prazo_execucao,
            garantia: m.garantia,
            validade: m.validade,
            desconto: Number(m.desconto) || 0,
            valorPecas: Number(m.valor_pecas) || 0,
            outrosCustos: Number(m.outros_custos) || 0,
            valorTotal: Number(m.valor_total) || 0,
            valorLucro: Number(m.valor_lucro) || 0,
            itens: Array.isArray(m.itens) ? m.itens : []
          };
        }),
        orcamentos: (res[6] || []).map(function (o) {
          return {
            id: o.id,
            codigo: o.codigo,
            clienteId: o.cliente_id,
            veiculoId: o.veiculo_id,
            mecanicoId: o.mecanico_id || '',
            data: o.data,
            validade: o.validade,
            formaPagamento: o.forma_pagamento,
            prazoExecucao: o.prazo_execucao,
            garantia: o.garantia,
            desconto: Number(o.desconto) || 0,
            status: o.status,
            problema: o.problema,
            diagnostico: o.diagnostico,
            solucao: o.solucao,
            itens: Array.isArray(o.itens) ? o.itens : [],
            valorTotal: Number(o.valor_total) || 0,
            valorPecas: Number(o.valor_pecas) || 0,
            outrosCustos: Number(o.outros_custos) || 0,
            valorLucro: Number(o.valor_lucro) || 0,
            obsInternas: o.obs_internas
          };
        }),
        ordens: (res[7] || []).map(function (o) {
          return {
            id: o.id,
            codigo: o.codigo,
            orcamentoId: o.orcamento_id || '',
            clienteId: o.cliente_id,
            veiculoId: o.veiculo_id,
            mecanicoId: o.mecanico_id || '',
            auxiliares: o.auxiliares,
            status: o.status,
            horarioChegada: o.horario_chegada,
            previsaoEntrega: o.previsao_entrega,
            horarioSaida: o.horario_saida,
            problema: o.problema,
            diagnostico: o.diagnostico,
            solucao: o.solucao,
            formaPagamento: o.forma_pagamento,
            prazoExecucao: o.prazo_execucao,
            garantia: o.garantia,
            desconto: Number(o.desconto) || 0,
            itens: Array.isArray(o.itens) ? o.itens : [],
            valorTotal: Number(o.valor_total) || 0,
            valorPecas: Number(o.valor_pecas) || 0,
            outrosCustos: Number(o.outros_custos) || 0,
            valorLucro: Number(o.valor_lucro) || 0,
            obsInternas: o.obs_internas,
            criadoEm: o.criado_em
          };
        }),
        patio: (res[8] || []).map(function (p) {
          return {
            id: p.id,
            clienteId: p.cliente_id,
            veiculoId: p.veiculo_id,
            osId: p.os_id || '',
            mecanicoId: p.mecanico_id || '',
            horarioChegada: p.horario_chegada,
            previsaoEntrega: p.previsao_entrega,
            horarioSaida: p.horario_saida,
            etapa: p.etapa,
            observacoes: p.observacoes
          };
        })
      };
      var now = new Date().toISOString();
      saveConfig(null, null, now);
      return nextState;
    });
  }

  // ==================== STORAGE (BUCKET oficina-arquivos) ====================
  function uploadFile(objectPath, content, contentType) {
    var cleanPath = String(objectPath || '').replace(/^\/+/, '');
    if (!cleanPath) return Promise.reject(new Error('Caminho do arquivo inválido.'));
    return apiFetch('/storage/v1/object/' + BUCKET + '/' + encodeURI(cleanPath), {
      method: 'POST',
      headers: headers({
        'Content-Type': contentType || 'application/octet-stream',
        'x-upsert': 'true'
      }),
      body: content
    });
  }

  function listFiles(prefix) {
    return apiFetch('/storage/v1/object/list/' + BUCKET, {
      method: 'POST',
      headers: headers({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        prefix: prefix || '',
        limit: 50,
        offset: 0,
        sortBy: { column: 'created_at', order: 'desc' }
      })
    });
  }

  window.EliteSupabase = {
    getConfig: getConfig,
    saveConfig: saveConfig,
    isConfigured: isConfigured,
    getSession: getSession,
    isAuthenticated: isAuthenticated,
    signIn: signIn,
    signUp: signUp,
    signOut: signOut,
    refreshSession: refreshSession,
    testConnection: testConnection,
    syncUploadAll: syncUploadAll,
    syncDownloadAll: syncDownloadAll,
    uploadFile: uploadFile,
    listFiles: listFiles,
    BUCKET: BUCKET
  };
})();
