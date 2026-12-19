(function (global) {
  'use strict';

  var WIN1252_EXTRA = {
    0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85,
    0x2020: 0x86, 0x2021: 0x87, 0x02C6: 0x88, 0x2030: 0x89, 0x0160: 0x8A,
    0x2039: 0x8B, 0x0152: 0x8C, 0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92,
    0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97,
    0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B, 0x0153: 0x9C,
    0x017E: 0x9E, 0x0178: 0x9F
  };

  // Converte caracteres fora do WinAnsi no equivalente mais próximo (ex.: ł -> l, œ já é nativo),
  // em vez de imprimir "?". Emojis e símbolos sem equivalente são omitidos.
  var EXTRA_MAP = {
    0x0141: 'L', 0x0142: 'l', 0x0110: 'D', 0x0111: 'd', 0x00D8: 'O', 0x00F8: 'o',
    0x2212: '-', 0x2010: '-', 0x2011: '-', 0x2012: '-', 0x2015: '-', 0x00A0: ' ',
    0x2192: '->', 0x2190: '<-', 0x2713: 'v', 0x2714: 'v', 0x2022: '*', 0x25CF: '*',
    0x2264: '<=', 0x2265: '>='
  };

  function transliterateChar(ch) {
    var code = ch.charCodeAt(0);
    if (EXTRA_MAP[code] !== undefined) return EXTRA_MAP[code];
    var base = '';
    try { base = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) { base = ''; }
    if (base && base.length && base.charCodeAt(0) >= 0x20 && base.charCodeAt(0) <= 0x7E) return base;
    return '';
  }

  function encodeWinAnsiBytes(str) {
    var s = String(str == null ? '' : str);
    var out = [];
    function pushCode(code) {
      if (code === 0x28 || code === 0x29 || code === 0x5C) out.push(0x5C); // escapa ( ) \
      out.push(code);
    }
    for (var i = 0; i < s.length; i++) {
      var code = s.charCodeAt(i);
      if (code === 0x0A || code === 0x0D || code === 0x09) {
        out.push(32);
      } else if (code >= 0x20 && code <= 0x7E) {
        pushCode(code);
      } else if (code >= 0xA0 && code <= 0xFF) {
        out.push(code);
      } else if (WIN1252_EXTRA[code] !== undefined) {
        out.push(WIN1252_EXTRA[code]);
      } else if (code >= 0xD800 && code <= 0xDBFF) {
        i++; // emoji / caractere fora do plano básico: pula o par substituto
      } else if (code === 0x200D || (code >= 0xFE00 && code <= 0xFE0F) || code === 0x200B) {
        // marcadores invisíveis (emoji): ignora
      } else {
        var tr = transliterateChar(s.charAt(i));
        for (var k = 0; k < tr.length; k++) pushCode(tr.charCodeAt(k));
      }
    }
    return out;
  }

  function asciiBytes(str) {
    var out = [];
    for (var i = 0; i < str.length; i++) {
      out.push(str.charCodeAt(i) & 0x7F);
    }
    return out;
  }

  function pushBytes(target, arr) {
    for (var i = 0; i < arr.length; i++) target.push(arr[i]);
  }

  function fmtCurrency(val) {
    var n = Number(val) || 0;
    return 'R$ ' + n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function wrapLines(text, maxWidthPt, fontSize) {
    var avgChar = fontSize * 0.50;
    var maxChars = Math.max(18, Math.floor(maxWidthPt / avgChar));
    var rawParagraphs = String(text || '-').split(/\r?\n/);
    var lines = [];
    rawParagraphs.forEach(function (para) {
      var words = para.trim().split(/\s+/);
      if (!words[0]) {
        lines.push('');
        return;
      }
      var cur = '';
      words.forEach(function (w) {
        if (!cur) {
          cur = w;
        } else if ((cur.length + 1 + w.length) <= maxChars) {
          cur += ' ' + w;
        } else {
          lines.push(cur);
          cur = w;
        }
      });
      if (cur) lines.push(cur);
    });
    return lines.length ? lines : ['-'];
  }

  // Minimal PDF 1.4 Canvas builder (A4: 595.28 x 841.89)
  function PdfDocBuilder() {
    this.pages = [];
    this.currentOps = [];
    this.y = 790;
    this.pageWidth = 595.28;
    this.pageHeight = 841.89;
    this.margin = 38;
    this.contentWidth = 595.28 - 76;
    this.newPage();
  }

  PdfDocBuilder.prototype.newPage = function () {
    if (this.currentOps.length > 0) {
      this.pages.push(this.currentOps.slice());
    }
    this.currentOps = [];
    this.y = 804;
  };

  PdfDocBuilder.prototype.ensureSpace = function (neededPt) {
    if (this.y - neededPt < 48) {
      this.newPage();
      return true;
    }
    return false;
  };

  PdfDocBuilder.prototype.rect = function (x, yBottom, w, h, fillRgb, strokeRgb, lineWidth) {
    var ops = this.currentOps;
    pushBytes(ops, asciiBytes('q\n'));
    if (fillRgb) {
      pushBytes(ops, asciiBytes(fillRgb[0] + ' ' + fillRgb[1] + ' ' + fillRgb[2] + ' rg\n'));
    }
    if (strokeRgb) {
      pushBytes(ops, asciiBytes((lineWidth || 0.7) + ' w\n'));
      pushBytes(ops, asciiBytes(strokeRgb[0] + ' ' + strokeRgb[1] + ' ' + strokeRgb[2] + ' RG\n'));
    }
    var mode = fillRgb && strokeRgb ? 'B' : (fillRgb ? 'f' : 'S');
    pushBytes(ops, asciiBytes(x.toFixed(2) + ' ' + yBottom.toFixed(2) + ' ' + w.toFixed(2) + ' ' + h.toFixed(2) + ' re ' + mode + '\n'));
    pushBytes(ops, asciiBytes('Q\n'));
  };

  PdfDocBuilder.prototype.line = function (x1, y1, x2, y2, strokeRgb, lineWidth) {
    var ops = this.currentOps;
    pushBytes(ops, asciiBytes('q\n' + (lineWidth || 0.6) + ' w\n'));
    pushBytes(ops, asciiBytes(strokeRgb[0] + ' ' + strokeRgb[1] + ' ' + strokeRgb[2] + ' RG\n'));
    pushBytes(ops, asciiBytes(x1.toFixed(2) + ' ' + y1.toFixed(2) + ' m ' + x2.toFixed(2) + ' ' + y2.toFixed(2) + ' l S\nQ\n'));
  };

  PdfDocBuilder.prototype.image = function (x, yBottom, w, h) {
    this.usesImage = true;
    pushBytes(this.currentOps, asciiBytes('q\n' + w.toFixed(2) + ' 0 0 ' + h.toFixed(2) + ' ' + x.toFixed(2) + ' ' + yBottom.toFixed(2) + ' cm\n/Im1 Do\nQ\n'));
  };

  PdfDocBuilder.prototype.text = function (str, x, y, size, bold, rgb) {
    var ops = this.currentOps;
    var fontName = bold ? '/F2' : '/F1';
    var c = rgb || [0.07, 0.07, 0.075];
    pushBytes(ops, asciiBytes('BT\n' + fontName + ' ' + size + ' Tf\n'));
    pushBytes(ops, asciiBytes(c[0] + ' ' + c[1] + ' ' + c[2] + ' rg\n'));
    pushBytes(ops, asciiBytes('1 0 0 1 ' + x.toFixed(2) + ' ' + y.toFixed(2) + ' Tm\n('));
    pushBytes(ops, encodeWinAnsiBytes(str));
    pushBytes(ops, asciiBytes(') Tj\nET\n'));
  };

  PdfDocBuilder.prototype.buildBytes = function () {
    if (this.currentOps.length > 0) {
      this.pages.push(this.currentOps.slice());
      this.currentOps = [];
    }

    var objects = [];
    // 1: Catalog, 2: Pages, 3: F1 Helvetica, 4: F2 Helvetica-Bold
    var totalPages = this.pages.length;
    var pageObjIds = [];
    for (var i = 0; i < totalPages; i++) {
      pageObjIds.push(5 + i * 2);
    }

    objects.push({ id: 1, body: asciiBytes('<< /Type /Catalog /Pages 2 0 R >>') });
    objects.push({
      id: 2,
      body: asciiBytes('<< /Type /Pages /Kids [' + pageObjIds.map(function (id) { return id + ' 0 R'; }).join(' ') + '] /Count ' + totalPages + ' >>')
    });
    objects.push({ id: 3, body: asciiBytes('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>') });
    objects.push({ id: 4, body: asciiBytes('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>') });

    for (var p = 0; p < totalPages; p++) {
      var pageId = 5 + p * 2;
      var contentId = pageId + 1;
      var streamBytes = this.pages[p];

      var imgId = 5 + totalPages * 2;
      objects.push({
        id: pageId,
        body: asciiBytes('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>' + (this.usesImage ? ' /XObject << /Im1 ' + imgId + ' 0 R >>' : '') + ' >> /Contents ' + contentId + ' 0 R >>')
      });

      var contentBody = [];
      pushBytes(contentBody, asciiBytes('<< /Length ' + streamBytes.length + ' >>\nstream\n'));
      pushBytes(contentBody, streamBytes);
      pushBytes(contentBody, asciiBytes('\nendstream'));
      objects.push({ id: contentId, body: contentBody });
    }

    if (this.usesImage && global.ELITE_LOGO && global.ELITE_LOGO.jpgB64) {
      var bin = atob(global.ELITE_LOGO.jpgB64);
      var jpg = [];
      for (var q = 0; q < bin.length; q++) jpg.push(bin.charCodeAt(q));
      var imgBody = [];
      pushBytes(imgBody, asciiBytes('<< /Type /XObject /Subtype /Image /Width ' + global.ELITE_LOGO.jpgW + ' /Height ' + global.ELITE_LOGO.jpgH + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpg.length + ' >>\nstream\n'));
      pushBytes(imgBody, jpg);
      pushBytes(imgBody, asciiBytes('\nendstream'));
      objects.push({ id: 5 + totalPages * 2, body: imgBody });
    }

    var pdf = [];
    pushBytes(pdf, asciiBytes('%PDF-1.4\n'));
    var offsets = [0];

    objects.forEach(function (obj) {
      offsets.push(pdf.length);
      pushBytes(pdf, asciiBytes(obj.id + ' 0 obj\n'));
      pushBytes(pdf, obj.body);
      pushBytes(pdf, asciiBytes('\nendobj\n'));
    });

    var xrefStart = pdf.length;
    pushBytes(pdf, asciiBytes('xref\n0 ' + (objects.length + 1) + '\n'));
    pushBytes(pdf, asciiBytes('0000000000 65535 f \n'));
    for (var k = 1; k < offsets.length; k++) {
      var offStr = String(offsets[k]);
      while (offStr.length < 10) offStr = '0' + offStr;
      pushBytes(pdf, asciiBytes(offStr + ' 00000 n \n'));
    }

    pushBytes(pdf, asciiBytes('trailer\n<< /Size ' + (objects.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xrefStart + '\n%%EOF'));
    return new Uint8Array(pdf);
  };

  function generateDocumentPDF(docType, audience, data) {
    // docType: 'os' | 'orcamento'
    // audience: 'cliente' | 'equipe'
    var isTeam = audience === 'equipe';
    var doc = new PdfDocBuilder();
    var m = doc.margin;
    var cw = doc.contentWidth;

    var BLACK = [0.039, 0.039, 0.039];
    var RED = [0.882, 0.114, 0.141];
    var LIGHT_BG = [0.98, 0.98, 0.98];
    var BORDER = [0.89, 0.89, 0.91];
    var MUTED = [0.44, 0.44, 0.48];
    var DARK = [0.07, 0.07, 0.075];
    var TOTAL_BG = [0.992, 0.969, 0.969];
    var GREEN_BG = [0.93, 0.99, 0.95];
    var AMBER_BG = [1.0, 0.98, 0.92];
    var AMBER_BORDER = [0.85, 0.47, 0.02];

    // CABEÇALHO: faixa preta com a logo + selo vermelho do documento
    var hasLogo = !!(global.ELITE_LOGO && global.ELITE_LOGO.jpgB64);
    var bandH = 60;
    doc.rect(m, doc.y - bandH, cw, bandH, BLACK, null);
    doc.rect(m, doc.y - bandH - 3, cw, 3, RED, null);
    if (hasLogo) {
      var lh = 44;
      var lw = lh * global.ELITE_LOGO.jpgW / global.ELITE_LOGO.jpgH;
      doc.image(m + 12, doc.y - bandH + (bandH - lh) / 2, lw, lh);
    } else {
      doc.text(data.oficina.nome || 'Elite Car', m + 14, doc.y - 38, 16, true, [1, 1, 1]);
    }

    var docLabel = docType === 'os' ? 'ORDEM DE SERVIÇO' : 'ORÇAMENTO';
    var badgeLabel = isTeam ? 'VIA INTERNA / EQUIPE' : 'VIA DO CLIENTE';
    doc.rect(m + cw - 175, doc.y - 54, 163, 46, RED, null);
    doc.text(docLabel, m + cw - 165, doc.y - 22, 10, true, [1, 1, 1]);
    doc.text(data.record.codigo + '  •  ' + data.record.status, m + cw - 165, doc.y - 34, 8.5, false, [1, 0.92, 0.92]);
    doc.text(badgeLabel, m + cw - 165, doc.y - 46, 8, true, [1, 0.94, 0.72]);

    doc.text('CNPJ: ' + (data.oficina.cnpj || '-') + '  |  Tel: ' + (data.oficina.telefone || '-') + '  |  ' + (data.oficina.endereco || ''), m, doc.y - bandH - 14, 8, false, MUTED);

    doc.y -= 84;

    // BLOCO 1: CLIENTE & VEÍCULO (2 colunas)
    var halfW = (cw - 10) / 2;
    doc.rect(m, doc.y - 84, halfW, 84, LIGHT_BG, BORDER, 0.7);
    doc.text('DADOS DO CLIENTE', m + 10, doc.y - 16, 8.5, true, RED);
    doc.text('Nome: ' + (data.cliente.nome || '-'), m + 10, doc.y - 31, 9, true, DARK);
    doc.text('Telefone: ' + (data.cliente.telefone || '-'), m + 10, doc.y - 45, 8.5, false, DARK);
    doc.text('CPF/CNPJ: ' + (data.cliente.documento || '-'), m + 10, doc.y - 58, 8.5, false, DARK);
    doc.text('Endereço: ' + (data.cliente.endereco || '-').slice(0, 44), m + 10, doc.y - 71, 8.5, false, MUTED);

    var rightX = m + halfW + 10;
    doc.rect(rightX, doc.y - 84, halfW, 84, LIGHT_BG, BORDER, 0.7);
    doc.text('DADOS DO VEÍCULO', rightX + 10, doc.y - 16, 8.5, true, RED);
    doc.text((data.veiculo.marca || '') + ' ' + (data.veiculo.modelo || '-'), rightX + 10, doc.y - 31, 9, true, DARK);
    doc.text('Placa: ' + (data.veiculo.placa || '-') + '   |   Ano: ' + (data.veiculo.ano || '-'), rightX + 10, doc.y - 45, 8.5, false, DARK);
    doc.text('Cor: ' + (data.veiculo.cor || '-') + '   |   KM: ' + (data.veiculo.km || '-'), rightX + 10, doc.y - 58, 8.5, false, DARK);
    doc.text('Combustível: ' + (data.veiculo.combustivel || '-'), rightX + 10, doc.y - 71, 8.5, false, MUTED);

    doc.y -= 96;

    // BLOCO 2: HORÁRIO DE CHEGADA, TEMPO NA OFICINA, PREVISÃO E RESPONSÁVEL
    doc.rect(m, doc.y - 48, cw, 48, [1, 1, 1], BORDER, 0.7);
    doc.text('CONTROLE DE ATENDIMENTO & PRAZOS', m + 10, doc.y - 14, 8, true, RED);
    var colW = cw / 4;
    doc.text('Chegada: ' + (data.timing.chegada || '-'), m + 10, doc.y - 32, 8.5, true, DARK);
    doc.text('Tempo na Oficina: ' + (data.timing.permanencia || '-'), m + colW + 4, doc.y - 32, 8.5, true, DARK);
    doc.text('Previsão Entrega: ' + (data.timing.previsao || '-'), m + colW * 2 + 4, doc.y - 32, 8.5, true, DARK);
    doc.text('Emissão: ' + data.dataEmissao, m + cw - 130, doc.y - 14, 8, false, MUTED);

    doc.y -= 60;

    // BLOCO 3: INFORMAÇÕES DO SERVIÇO (VISÍVEL AO CLIENTE)
    function drawTextSection(title, content, bgRgb, borderRgb, titleRgb) {
      var lines = wrapLines(content || 'Não informado.', cw - 20, 9);
      var boxH = 26 + lines.length * 13;
      doc.ensureSpace(boxH + 10);
      doc.rect(m, doc.y - boxH, cw, boxH, bgRgb || [1, 1, 1], borderRgb || BORDER, 0.7);
      doc.text(title, m + 10, doc.y - 15, 8.5, true, titleRgb || RED);
      var ly = doc.y - 30;
      lines.forEach(function (ln) {
        doc.text(ln, m + 10, ly, 9, false, DARK);
        ly -= 13;
      });
      doc.y -= (boxH + 10);
    }

    drawTextSection('PROBLEMA RELATADO', data.record.problema, [1, 1, 1], BORDER, RED);
    drawTextSection('DIAGNÓSTICO TÉCNICO', data.record.diagnostico, [1, 1, 1], BORDER, RED);
    drawTextSection('SOLUÇÃO / SERVIÇOS EXECUTADOS', data.record.solucao, [1, 1, 1], BORDER, RED);

    // ITENS DETALHADOS (SERVIÇOS E PEÇAS PARA O CLIENTE - SEM CUSTO INTERNO)
    var itens = Array.isArray(data.record.itens) ? data.record.itens : [];
    if (itens.length > 0) {
      var rowH = 18;
      var tableH = 38 + itens.length * rowH;
      doc.ensureSpace(Math.min(tableH + 14, 180));
      doc.rect(m, doc.y - 22, cw, 22, LIGHT_BG, BORDER, 0.7);
      doc.text('ITENS / SERVIÇOS E PEÇAS', m + 8, doc.y - 14, 8, true, RED);
      doc.text('QTD', m + cw - 170, doc.y - 14, 8, true, MUTED);
      doc.text('UNITÁRIO', m + cw - 125, doc.y - 14, 8, true, MUTED);
      doc.text('SUBTOTAL', m + cw - 62, doc.y - 14, 8, true, MUTED);
      doc.y -= 22;

      itens.forEach(function (it) {
        if (doc.ensureSpace(rowH + 10)) {
          doc.rect(m, doc.y - 20, cw, 20, LIGHT_BG, BORDER, 0.7);
          doc.text('ITENS (continuação)', m + 8, doc.y - 13, 8, true, RED);
          doc.y -= 20;
        }
        var qtd = Number(it.qtd) || 1;
        var vUnit = Number(it.valorUnit) || 0;
        var sub = qtd * vUnit;
        var tipoTag = it.tipo === 'Peça' ? '[Peça] ' : '[Serviço] ';
        var desc = (tipoTag + (it.descricao || '-')).slice(0, 56);
        doc.rect(m, doc.y - rowH, cw, rowH, [1, 1, 1], BORDER, 0.5);
        doc.text(desc, m + 8, doc.y - 12, 8.5, false, DARK);
        doc.text(String(qtd), m + cw - 165, doc.y - 12, 8.5, false, DARK);
        doc.text(fmtCurrency(vUnit), m + cw - 125, doc.y - 12, 8.5, false, DARK);
        doc.text(fmtCurrency(sub), m + cw - 62, doc.y - 12, 8.5, true, DARK);
        doc.y -= rowH;
      });
      doc.y -= 10;
    }

    // CONDIÇÕES COMERCIAIS (FORMA DE PAGAMENTO, PRAZO, GARANTIA, DESCONTO)
    if (data.record.formaPagamento || data.record.garantia || data.record.prazoExecucao || Number(data.record.desconto) > 0) {
      doc.ensureSpace(44);
      doc.rect(m, doc.y - 34, cw, 34, LIGHT_BG, BORDER, 0.7);
      doc.text('CONDIÇÕES: Pagamento: ' + (data.record.formaPagamento || 'A combinar') + '   |   Prazo: ' + (data.record.prazoExecucao || 'A combinar'), m + 10, doc.y - 14, 8, false, DARK);
      doc.text('Garantia: ' + (data.record.garantia || '90 dias') + (Number(data.record.desconto) > 0 ? ('   |   Desconto aplicado: ' + fmtCurrency(data.record.desconto)) : ''), m + 10, doc.y - 26, 8, false, MUTED);
      doc.y -= 44;
    }

    // VALOR TOTAL PARA O CLIENTE
    doc.ensureSpace(54);
    doc.rect(m, doc.y - 44, cw, 44, TOTAL_BG, RED, 1.0);
    doc.text('VALOR TOTAL PARA O CLIENTE', m + 12, doc.y - 18, 9, true, RED);
    doc.text(
      docType === 'orcamento'
        ? 'Validade do orçamento: ' + (data.record.validade || '15 dias') + ' • Garantia: ' + (data.record.garantia || '90 dias')
        : 'Garantia: ' + (data.record.garantia || '90 dias conforme termo da Elite Car'),
      m + 12, doc.y - 33, 8, false, MUTED
    );
    doc.text(fmtCurrency(data.record.valorTotal), m + cw - 150, doc.y - 26, 15, true, RED);
    doc.y -= 56;

    // SEÇÃO DA EQUIPE (APENAS QUANDO audience === 'equipe')
    if (isTeam) {
      doc.ensureSpace(140);
      doc.rect(m, doc.y - 126, cw, 126, AMBER_BG, AMBER_BORDER, 1.0);
      doc.text('INFORMAÇÕES DA EQUIPE & DADOS RESTRITOS DA EMPRESA (CONFIDENCIAL)', m + 10, doc.y - 16, 8.5, true, [0.71, 0.33, 0.04]);

      doc.text('Mecânico Responsável: ' + (data.equipe.mecanicoNome || 'Não atribuído'), m + 10, doc.y - 34, 9, true, DARK);
      doc.text('Especialidade / Cargo: ' + (data.equipe.mecanicoCargo || '-'), m + 280, doc.y - 34, 9, false, DARK);
      doc.text('Equipe de Apoio: ' + (data.equipe.auxiliares || 'Nenhuma'), m + 10, doc.y - 49, 8.5, false, MUTED);

      doc.line(m + 10, doc.y - 58, m + cw - 10, doc.y - 58, AMBER_BORDER, 0.5);

      var pecas = Number(data.record.valorPecas) || 0;
      var outros = Number(data.record.outrosCustos) || 0;
      var total = Number(data.record.valorTotal) || 0;
      var lucro = Number(data.record.valorLucro);
      if (isNaN(lucro)) lucro = total - pecas - outros;
      var margem = total > 0 ? ((lucro / total) * 100).toFixed(1) + '%' : '0.0%';

      doc.text('Valor das Peças (Custo): ' + fmtCurrency(pecas), m + 10, doc.y - 75, 9.5, true, DARK);
      doc.text('Outros Custos Internos: ' + fmtCurrency(outros), m + 195, doc.y - 75, 9, false, DARK);
      doc.text('Valor do Lucro: ' + fmtCurrency(lucro) + ' (' + margem + ')', m + 365, doc.y - 75, 9.5, true, [0.08, 0.50, 0.24]);

      var obsLines = wrapLines('Obs. Internas: ' + (data.record.obsInternas || 'Sem observações internas.'), cw - 20, 8.5);
      doc.text(obsLines[0] || '', m + 10, doc.y - 96, 8.5, false, DARK);
      if (obsLines[1]) {
        doc.text(obsLines[1], m + 10, doc.y - 109, 8.5, false, DARK);
      }

      doc.y -= 138;
    } else {
      // Para o cliente: opcionalmente exibe quem atendeu na equipe sem expor custos/lucros
      doc.ensureSpace(40);
      doc.rect(m, doc.y - 30, cw, 30, LIGHT_BG, BORDER, 0.6);
      doc.text('Atendimento Técnico Responsável: ' + (data.equipe.mecanicoNome || 'Equipe Técnica da Oficina'), m + 10, doc.y - 18, 8.5, false, MUTED);
      doc.y -= 42;
    }

    // ASSINATURAS
    doc.ensureSpace(40);
    var sigY = Math.min(doc.y - 26, 90);
    doc.line(m + 10, sigY, m + 230, sigY, MUTED, 0.7);
    doc.text('Assinatura do Cliente: ' + (data.cliente.nome || ''), m + 10, sigY - 13, 8, false, MUTED);

    doc.line(m + cw - 230, sigY, m + cw - 10, sigY, MUTED, 0.7);
    doc.text('Responsável Oficina (' + (data.equipe.mecanicoNome || 'Oficina') + ')', m + cw - 230, sigY - 13, 8, false, MUTED);

    var bytes = doc.buildBytes();
    var blob = new Blob([bytes], { type: 'application/pdf' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    var prefix = docType === 'os' ? 'OS' : 'Orcamento';
    var suffix = isTeam ? 'Equipe' : 'Cliente';
    a.href = url;
    a.download = data.record.codigo + '-' + suffix + '.pdf';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function buildPrintableHTML(docType, audience, data) {
    var isTeam = audience === 'equipe';
    var docLabel = docType === 'os' ? 'ORDEM DE SERVIÇO' : 'ORÇAMENTO';
    var pecas = Number(data.record.valorPecas) || 0;
    var outros = Number(data.record.outrosCustos) || 0;
    var total = Number(data.record.valorTotal) || 0;
    var lucro = isNaN(Number(data.record.valorLucro)) ? (total - pecas - outros) : Number(data.record.valorLucro);
    var margem = total > 0 ? ((lucro / total) * 100).toFixed(1) + '%' : '0.0%';

    var logoHtml = (global.ELITE_LOGO && global.ELITE_LOGO.png)
      ? '<img src="' + global.ELITE_LOGO.png + '" alt="' + escapeHtml(data.oficina.nome) + '" style="display:block;height:52px;width:auto;" />'
      : '<div style="font-size:18px;font-weight:700;">' + escapeHtml(data.oficina.nome) + '</div>';

    var itensHtml = '';
    var itensList = Array.isArray(data.record.itens) ? data.record.itens : [];
    if (itensList.length > 0) {
      itensHtml = [
        '<div style="border:1px solid #e4e4e7;border-radius:8px;padding:12px;margin-top:10px;">',
        '  <div style="font-size:11px;font-weight:700;color:#e11d24;margin-bottom:6px;">ITENS / PEÇAS E SERVIÇOS</div>',
        '  <table style="width:100%;border-collapse:collapse;font-size:12px;">',
        '    <thead><tr style="background:#fafafa;border-bottom:1px solid #e4e4e7;"><th style="text-align:left;padding:6px;">Tipo</th><th style="text-align:left;padding:6px;">Descrição</th><th style="text-align:right;padding:6px;">Qtd</th><th style="text-align:right;padding:6px;">Unitário</th><th style="text-align:right;padding:6px;">Subtotal</th></tr></thead>',
        '    <tbody>',
        itensList.map(function (it) {
          var q = Number(it.qtd) || 1;
          var u = Number(it.valorUnit) || 0;
          return '<tr style="border-bottom:1px solid #f4f4f5;"><td style="padding:6px;">' + escapeHtml(it.tipo || 'Serviço') + '</td><td style="padding:6px;">' + escapeHtml(it.descricao || '-') + '</td><td style="padding:6px;text-align:right;">' + q + '</td><td style="padding:6px;text-align:right;">' + fmtCurrency(u) + '</td><td style="padding:6px;text-align:right;font-weight:600;">' + fmtCurrency(q * u) + '</td></tr>';
        }).join(''),
        '    </tbody>',
        '  </table>',
        '</div>'
      ].join('');
    }

    var condHtml = (data.record.formaPagamento || data.record.garantia || data.record.prazoExecucao || Number(data.record.desconto) > 0) ? (
      '<div style="border:1px solid #e4e4e7;background:#fafafa;border-radius:8px;padding:10px 12px;margin-top:10px;display:grid;grid-template-columns:repeat(4,1fr);gap:8px;font-size:12px;">' +
      '  <div><span style="color:#71717a;display:block;font-size:10px;font-weight:700;">PAGAMENTO</span><strong>' + escapeHtml(data.record.formaPagamento || 'A combinar') + '</strong></div>' +
      '  <div><span style="color:#71717a;display:block;font-size:10px;font-weight:700;">PRAZO EXECUÇÃO</span><strong>' + escapeHtml(data.record.prazoExecucao || 'A combinar') + '</strong></div>' +
      '  <div><span style="color:#71717a;display:block;font-size:10px;font-weight:700;">GARANTIA</span><strong>' + escapeHtml(data.record.garantia || '90 dias') + '</strong></div>' +
      '  <div><span style="color:#71717a;display:block;font-size:10px;font-weight:700;">DESCONTO</span><strong>' + fmtCurrency(data.record.desconto || 0) + '</strong></div>' +
      '</div>'
    ) : '';

    return [
      '<div style="font-family:Segoe UI,Arial,sans-serif;color:#111113;max-width:800px;margin:0 auto;">',
      '  <div style="background:#0a0a0a;color:#fff;padding:14px 20px;border-radius:10px;border-bottom:4px solid #e11d24;display:flex;justify-content:space-between;align-items:center;gap:14px;-webkit-print-color-adjust:exact;print-color-adjust:exact;">',
      '    <div>',
      logoHtml,
      '    </div>',
      '    <div style="background:#e11d24;padding:10px 14px;border-radius:8px;text-align:right;-webkit-print-color-adjust:exact;print-color-adjust:exact;">',
      '      <div style="font-size:13px;font-weight:700;">' + docLabel + ' ' + escapeHtml(data.record.codigo) + '</div>',
      '      <div style="font-size:11px;margin-top:2px;">Status: ' + escapeHtml(data.record.status) + '</div>',
      '      <div style="font-size:11px;font-weight:700;color:#fef08a;margin-top:2px;">' + (isTeam ? 'VIA DA EQUIPE / EMPRESA' : 'VIA DO CLIENTE') + '</div>',
      '    </div>',
      '  </div>',
      '  <div style="font-size:11.5px;color:#52525b;margin-top:8px;">CNPJ: ' + escapeHtml(data.oficina.cnpj || '-') + ' &nbsp;|&nbsp; Tel: ' + escapeHtml(data.oficina.telefone || '-') + ' &nbsp;|&nbsp; ' + escapeHtml(data.oficina.endereco || '') + '</div>',
      '  <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:14px;">',
      '    <div style="border:1px solid #e4e4e7;background:#fafafa;border-radius:8px;padding:12px;">',
      '      <div style="font-size:11px;font-weight:700;color:#e11d24;margin-bottom:6px;">DADOS DO CLIENTE</div>',
      '      <div><strong>' + escapeHtml(data.cliente.nome) + '</strong></div>',
      '      <div style="font-size:12px;margin-top:3px;">Telefone: ' + escapeHtml(data.cliente.telefone || '-') + '</div>',
      '      <div style="font-size:12px;">CPF/CNPJ: ' + escapeHtml(data.cliente.documento || '-') + '</div>',
      '      <div style="font-size:12px;color:#52525b;">Endereço: ' + escapeHtml(data.cliente.endereco || '-') + '</div>',
      '    </div>',
      '    <div style="border:1px solid #e4e4e7;background:#fafafa;border-radius:8px;padding:12px;">',
      '      <div style="font-size:11px;font-weight:700;color:#e11d24;margin-bottom:6px;">DADOS DO VEÍCULO</div>',
      '      <div><strong>' + escapeHtml((data.veiculo.marca || '') + ' ' + (data.veiculo.modelo || '')) + '</strong></div>',
      '      <div style="font-size:12px;margin-top:3px;">Placa: ' + escapeHtml(data.veiculo.placa || '-') + ' | Ano: ' + escapeHtml(data.veiculo.ano || '-') + '</div>',
      '      <div style="font-size:12px;">Cor: ' + escapeHtml(data.veiculo.cor || '-') + ' | KM: ' + escapeHtml(data.veiculo.km || '-') + '</div>',
      '      <div style="font-size:12px;color:#52525b;">Combustível: ' + escapeHtml(data.veiculo.combustivel || '-') + '</div>',
      '    </div>',
      '  </div>',
      '  <div style="border:1px solid #e4e4e7;border-radius:8px;padding:10px 14px;margin-top:12px;display:grid;grid-template-columns:repeat(4,1fr);gap:8px;font-size:12px;">',
      '    <div><span style="color:#71717a;display:block;font-size:10px;font-weight:700;">CHEGADA</span><strong>' + escapeHtml(data.timing.chegada || '-') + '</strong></div>',
      '    <div><span style="color:#71717a;display:block;font-size:10px;font-weight:700;">TEMPO NA OFICINA</span><strong>' + escapeHtml(data.timing.permanencia || '-') + '</strong></div>',
      '    <div><span style="color:#71717a;display:block;font-size:10px;font-weight:700;">PREVISÃO ENTREGA</span><strong>' + escapeHtml(data.timing.previsao || '-') + '</strong></div>',
      '    <div><span style="color:#71717a;display:block;font-size:10px;font-weight:700;">RESPONSÁVEL</span><strong>' + escapeHtml(data.equipe.mecanicoNome || 'Equipe') + '</strong></div>',
      '  </div>',
      '  <div style="border:1px solid #e4e4e7;border-radius:8px;padding:12px;margin-top:12px;">',
      '    <div style="font-size:11px;font-weight:700;color:#e11d24;margin-bottom:4px;">PROBLEMA RELATADO</div>',
      '    <div style="white-space:pre-wrap;font-size:13px;">' + escapeHtml(data.record.problema || '-') + '</div>',
      '  </div>',
      '  <div style="border:1px solid #e4e4e7;border-radius:8px;padding:12px;margin-top:10px;">',
      '    <div style="font-size:11px;font-weight:700;color:#e11d24;margin-bottom:4px;">DIAGNÓSTICO</div>',
      '    <div style="white-space:pre-wrap;font-size:13px;">' + escapeHtml(data.record.diagnostico || '-') + '</div>',
      '  </div>',
      '  <div style="border:1px solid #e4e4e7;border-radius:8px;padding:12px;margin-top:10px;">',
      '    <div style="font-size:11px;font-weight:700;color:#e11d24;margin-bottom:4px;">SOLUÇÃO</div>',
      '    <div style="white-space:pre-wrap;font-size:13px;">' + escapeHtml(data.record.solucao || '-') + '</div>',
      '  </div>',
      itensHtml,
      condHtml,
      '  <div style="border:1.5px solid #e11d24;background:#fdf7f7;border-radius:8px;padding:14px 16px;margin-top:12px;display:flex;justify-content:space-between;align-items:center;">',
      '    <div><div style="font-size:12px;font-weight:700;color:#b4141a;">VALOR TOTAL</div><div style="font-size:11px;color:#52525b;">' + (docType === 'orcamento' ? 'Validade: ' + escapeHtml(data.record.validade || '15 dias') : 'Emitido em ' + escapeHtml(data.dataEmissao)) + '</div></div>',
      '    <div style="font-size:20px;font-weight:700;color:#e11d24;">' + fmtCurrency(total) + '</div>',
      '  </div>',
      isTeam ? (
        '  <div style="border:2px dashed #d97706;background:#fffbeb;border-radius:8px;padding:14px 16px;margin-top:12px;">' +
        '    <div style="font-size:11px;font-weight:700;color:#b45309;margin-bottom:8px;">INFORMAÇÕES DA EQUIPE &amp; DADOS RESTRITOS DA EMPRESA</div>' +
        '    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;font-size:12.5px;">' +
        '      <div><span style="color:#71717a;display:block;font-size:11px;">Mecânico / Equipe</span><strong>' + escapeHtml(data.equipe.mecanicoNome || '-') + '</strong> (' + escapeHtml(data.equipe.mecanicoCargo || '-') + ')</div>' +
        '      <div><span style="color:#71717a;display:block;font-size:11px;">Valor das Peças (Custo)</span><strong>' + fmtCurrency(pecas) + '</strong></div>' +
        '      <div><span style="color:#71717a;display:block;font-size:11px;">Valor do Lucro</span><strong style="color:#15803d;">' + fmtCurrency(lucro) + ' (' + margem + ')</strong></div>' +
        '    </div>' +
        '    <div style="margin-top:8px;font-size:12px;color:#3f3f46;"><strong>Obs. Internas:</strong> ' + escapeHtml(data.record.obsInternas || 'Sem observações.') + '</div>' +
        '  </div>'
      ) : '',
      '  <div style="display:grid;grid-template-columns:1fr 1fr;gap:32px;margin-top:34px;font-size:11.5px;color:#71717a;">',
      '    <div style="border-top:1px solid #a1a1aa;padding-top:6px;">Assinatura do Cliente: ' + escapeHtml(data.cliente.nome) + '</div>',
      '    <div style="border-top:1px solid #a1a1aa;padding-top:6px;">Responsável Oficina: ' + escapeHtml(data.equipe.mecanicoNome || 'Equipe') + '</div>',
      '  </div>',
      '</div>'
    ].join('\n');
  }

  global.OficinaPDF = {
    generateDocumentPDF: generateDocumentPDF,
    buildPrintableHTML: buildPrintableHTML
  };
})(window);
