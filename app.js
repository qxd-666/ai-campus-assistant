/* 学习伴侣 · AI 校园学习助手 — 交互逻辑 */
(function () {
  'use strict';

  var D = window.APP_DATA;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var PAGE_META = {
    dashboard: ['工作台', '首页概览'],
    chat: ['AI 工具', '智能问答'],
    library: ['资源中心', '学习资料'],
    planner: ['AI 工具', '学习计划'],
    prompts: ['AI 工具', '提示词工坊'],
    about: ['项目信息', '关于项目']
  };

  var state = {
    page: 'dashboard',
    turns: 0,
    sources: [],
    prompts: [],
    currentPrompt: '',
    selectedTemplate: D.promptTemplates[0].id,
    resourceCategory: '全部',
    resourceKeyword: ''
  };

  function icon(id) {
    var symbol = id.indexOf('i-') === 0 ? id : 'i-' + id;
    return '<svg><use href="#' + symbol + '"/></svg>';
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function toast(text) {
    var el = $('#toast');
    $('#toastText').textContent = text;
    el.classList.add('show');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () { el.classList.remove('show'); }, 2000);
  }

  /* ---------- 导航 ---------- */
  function go(page) {
    if (!PAGE_META[page]) return;
    state.page = page;
    $$('.page').forEach(function (p) { p.classList.toggle('active', p.id === 'page-' + page); });
    $$('.nav-item').forEach(function (b) { b.classList.toggle('active', b.dataset.page === page); });
    $('#pageKicker').textContent = PAGE_META[page][0];
    $('#pageTitle').textContent = PAGE_META[page][1];
    $('#sidebar').classList.remove('open');
    $('#sidebarMask').classList.remove('show');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-page]');
    if (t) go(t.dataset.page);
  });
  $('#menuBtn').addEventListener('click', function () {
    $('#sidebar').classList.add('open');
    $('#sidebarMask').classList.add('show');
  });
  function closeSidebar() {
    $('#sidebar').classList.remove('open');
    $('#sidebarMask').classList.remove('show');
  }
  $('#sidebarClose').addEventListener('click', closeSidebar);
  $('#sidebarMask').addEventListener('click', closeSidebar);

  /* ---------- 首页 ---------- */
  function renderHome() {
    $('#statKnowledge').textContent = D.knowledge.length;
    $('#statResources').textContent = D.resources.length;
    $('#statTemplates').textContent = D.promptTemplates.length;

    $('#quickGrid').innerHTML = D.quickQuestions.map(function (q) {
      return '<button class="quick-card" data-question="' + esc(q) + '">' + icon('light') +
        '<span>' + esc(q) + '</span><em>提问 →</em></button>';
    }).join('');

    $('#chatQuick').innerHTML = D.quickQuestions.map(function (q) {
      return '<button class="quick-pill" data-question="' + esc(q) + '">' + esc(q) + '</button>';
    }).join('');
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-question]');
    if (!t) return;
    go('chat');
    $('#chatInput').value = t.dataset.question;
    ask(t.dataset.question);
  });

  /* ---------- 智能问答 ---------- */
  var messages = $('#chatMessages');

  function addMessage(role, title, body, source) {
    var wrap = document.createElement('div');
    wrap.className = 'msg ' + role;
    var avatar = role === 'bot' ? icon('sparkles') : '学';
    var bubble = '<div class="msg-bubble">' + (title ? '<strong>' + esc(title) + '</strong>' : '') + esc(body);
    if (source) bubble += '<span class="msg-source">' + icon('layers') + esc(source) + '</span>';
    bubble += '</div>';
    wrap.innerHTML = '<div class="msg-avatar">' + avatar + '</div>' + bubble;
    messages.appendChild(wrap);
    messages.scrollTop = messages.scrollHeight;
  }

  function tokenize(text) {
    var s = String(text).toLowerCase();
    var tokens = [];
    var ascii = s.match(/[a-z0-9]{2,}/g) || [];
    tokens = tokens.concat(ascii);
    var zh = s.replace(/[^一-龥]/g, '');
    for (var i = 0; i < zh.length - 1; i++) tokens.push(zh.slice(i, i + 2));
    return tokens;
  }

  function retrieve(query) {
    var q = String(query).toLowerCase();
    var tokens = tokenize(q);
    var scored = D.knowledge.map(function (k) {
      var score = 0;
      var matched = [];
      k.keywords.forEach(function (kw) {
        if (q.indexOf(String(kw).toLowerCase()) !== -1) { score += 4; matched.push(kw); }
      });
      var hay = (k.question + k.keywords.join('') + k.answer).toLowerCase();
      tokens.forEach(function (tk) {
        if (hay.indexOf(tk) !== -1) score += 1;
      });
      if (k.topic && q.indexOf(k.topic.toLowerCase()) !== -1) score += 3;
      return { item: k, score: score, matched: matched };
    });
    scored.sort(function (a, b) { return b.score - a.score; });
    return scored;
  }

  function composeAnswer(query, results) {
    var best = results[0];
    if (!best || best.score < 3) {
      return {
        title: '我暂时没有找到高匹配度的条目',
        body: '可以试试换一种问法，或补充课程、场景等背景信息。\n\n你可能想问：\n• 课程设计报告怎么写才规范？\n• 使用 AI 工具写作业需要注意什么？\n• 期末考试怎么高效复习？\n• 代码报错该怎么让 AI 帮忙调试？\n\n也可以到「学习资料」页面直接搜索关键词。',
        source: '本地知识库 · 未命中'
      };
    }
    var body = best.item.answer;
    var extra = [];
    if (/计划|安排|日程|复习计划/.test(query)) extra.push('需要按天拆分任务的话，可以打开「学习计划」页面自动生成周计划。');
    if (/提示词|prompt|怎么写提示/.test(query)) extra.push('需要可直接复用的模板，可以打开「提示词工坊」选择场景并填入变量。');
    if (extra.length) body += '\n\n提示：' + extra.join('');
    if (results[1] && results[1].score >= 4 && results[1].item.id !== best.item.id) {
      body += '\n\n相关内容：「' + results[1].item.topic + '」也可能对你有帮助，可以换个关键词再问。';
    }
    return { title: '检索到相关内容 · ' + best.item.topic, body: body, source: best.item.source };
  }

  function ask(query) {
    query = String(query || '').trim();
    if (!query) return;
    addMessage('user', '', query);
    $('#chatInput').value = '';
    var typing = document.createElement('div');
    typing.className = 'msg bot';
    typing.id = 'typingMsg';
    typing.innerHTML = '<div class="msg-avatar">' + icon('sparkles') + '</div><div class="msg-bubble typing"><span></span><span></span><span></span></div>';
    messages.appendChild(typing);
    messages.scrollTop = messages.scrollHeight;

    setTimeout(function () {
      var old = $('#typingMsg');
      if (old) old.remove();
      var results = retrieve(query);
      var answer = composeAnswer(query, results);
      addMessage('bot', answer.title, answer.body, answer.source);
      state.turns += 1;
      $('#statTurns').textContent = state.turns;

      var valid = results.filter(function (r) { return r.score >= 3; }).slice(0, 3);
      state.sources = valid.map(function (r) { return r.item; });
      $('#sourceList').innerHTML = state.sources.length
        ? state.sources.map(function (k) {
            return '<div class="source-item"><strong>' + esc(k.topic) + '</strong><span>' + esc(k.source) + ' · ' + esc(k.keywords.slice(0, 3).join(' / ')) + '</span></div>';
          }).join('')
        : '<p class="muted">本轮未命中知识库条目，试试更具体的关键词。</p>';
    }, 480);
  }

  $('#chatForm').addEventListener('submit', function (e) { e.preventDefault(); ask($('#chatInput').value); });
  $('#clearChat').addEventListener('click', function () {
    messages.innerHTML = '';
    state.turns = 0;
    state.sources = [];
    $('#statTurns').textContent = '0';
    $('#sourceList').innerHTML = '<p class="muted">提出问题后，这里会显示回答所依据的知识条目。</p>';
    greet();
    toast('对话已清空');
  });
  function greet() {
    addMessage('bot', '你好，我是学习伴侣',
      '我可以帮你检索校园学习常见问题、查找学习资料、生成复习计划，或者写一条结构清晰的提示词。\n\n直接输入问题，或点击下方的快捷问题开始。', '本地知识库已加载');
  }

  /* ---------- 学习资料 ---------- */
  function resourceIcon(type) {
    if (/PDF/.test(type)) return 'i-book';
    if (/Word/.test(type)) return 'i-copy';
    if (/试卷|Markdown|清单/.test(type)) return 'i-layers';
    if (/思维导图/.test(type)) return 'i-light';
    return 'i-info';
  }
  function renderResources() {
    var kw = state.resourceKeyword.toLowerCase();
    var list = D.resources.filter(function (r) {
      var catOk = state.resourceCategory === '全部' || r.category === state.resourceCategory;
      var text = (r.title + r.desc + r.tags.join('') + r.category + r.type).toLowerCase();
      return catOk && (!kw || text.indexOf(kw) !== -1);
    });
    $('#resourceEmpty').hidden = list.length > 0;
    $('#resourceGrid').innerHTML = list.map(function (r) {
      return '<article class="resource-card">' +
        '<div class="resource-top"><span class="resource-type ' + r.color + '">' + icon(resourceIcon(r.type)) + '</span><span class="resource-date">' + esc(r.updated) + '</span></div>' +
        '<h3>' + esc(r.title) + '</h3><p>' + esc(r.desc) + '</p>' +
        '<div class="tag-row">' + r.tags.map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('') + '</div>' +
        '<div class="resource-foot"><span class="resource-cat">' + esc(r.category) + ' · ' + esc(r.type) + '</span>' + icon('i-arrow') + '</div>' +
        '</article>';
    }).join('');
  }
  function renderFilters() {
    var cats = ['全部'];
    D.resources.forEach(function (r) { if (cats.indexOf(r.category) === -1) cats.push(r.category); });
    $('#resourceFilters').innerHTML = cats.map(function (c) {
      return '<button class="filter-chip' + (c === state.resourceCategory ? ' active' : '') + '" data-cat="' + esc(c) + '">' + esc(c) + '</button>';
    }).join('');
  }
  $('#resourceFilters').addEventListener('click', function (e) {
    var t = e.target.closest('[data-cat]');
    if (!t) return;
    state.resourceCategory = t.dataset.cat;
    renderFilters();
    renderResources();
  });
  $('#resourceSearch').addEventListener('input', function (e) {
    state.resourceKeyword = e.target.value.trim();
    renderResources();
  });

  /* ---------- 学习计划 ---------- */
  function renderPlan(e) {
    e.preventDefault();
    var subjects = $('#planSubjects').value.split(/[、,，;；\n]+/).map(function (s) { return s.trim(); }).filter(Boolean);
    if (!subjects.length) { toast('请至少填写一个科目'); return; }
    var days = Math.max(3, Math.min(180, parseInt($('#planDays').value, 10) || 21));
    var hours = Math.max(1, Math.min(12, parseInt($('#planHours').value, 10) || 3));
    var priority = $('#planPriority').value.trim();
    var note = $('#planNote').value.trim();
    if (priority) {
      var idx = subjects.indexOf(priority);
      if (idx > 0) { subjects.splice(idx, 1); subjects.unshift(priority); }
    }
    var weights = subjects.map(function (s) { return s === priority ? 1.6 : 1; });
    var totalW = weights.reduce(function (a, b) { return a + b; }, 0);

    var phases = [
      { name: '第一阶段 · 基础梳理', ratio: .4, task: function (s, d) { return '梳理《' + s + '》核心章节知识框架，完成课后基础题，标记不理解的知识点（约 ' + d + ' 天）。'; }, out: '知识框架图 + 疑问清单' },
      { name: '第二阶段 · 真题强化', ratio: .35, task: function (s, d) { return '限时完成《' + s + '》近三年真题，按题型整理高频考点与错题（约 ' + d + ' 天）。'; }, out: '真题答案 + 错题清单' },
      { name: '第三阶段 · 冲刺复盘', ratio: .25, task: function (s, d) { return '只复盘《' + s + '》错题与高频考点，完成 1 次全真模拟（约 ' + d + ' 天）。'; }, out: '模拟卷 + 最终速记卡' }
    ];

    var html = '<div class="plan-summary">' +
      '<span class="summary-chip">总计 <strong>' + days + '</strong> 天</span>' +
      '<span class="summary-chip">每日 <strong>' + hours + '</strong> 小时</span>' +
      '<span class="summary-chip">总投入 <strong>' + (days * hours) + '</strong> 小时</span>' +
      '<span class="summary-chip">科目 <strong>' + subjects.length + '</strong> 门</span></div>';

    phases.forEach(function (ph, i) {
      var d = Math.max(1, Math.round(days * ph.ratio));
      html += '<div class="plan-phase"><div class="plan-phase-head">' +
        '<span class="phase-num ' + ['blue', 'violet', 'green'][i] + '">' + (i + 1) + '</span>' +
        '<strong>' + ph.name + '</strong><span>约 ' + d + ' 天 · 第 ' + (i === 0 ? 1 : Math.round(days * phases.slice(0, i).reduce(function (a, p) { return a + p.ratio; }, 0)) + 1) + ' 天起</span></div>' +
        '<table class="plan-table"><thead><tr><th>科目</th><th>建议时长</th><th>具体任务</th><th>产出物</th></tr></thead><tbody>';
      subjects.forEach(function (s, si) {
        var h = (hours * weights[si] / totalW).toFixed(1);
        html += '<tr><td><strong>' + esc(s) + '</strong></td><td>约 ' + h + ' h/天</td><td>' + esc(ph.task(s, Math.max(2, Math.round(d / subjects.length)))) + '</td><td>' + esc(ph.out) + '</td></tr>';
      });
      html += '</tbody></table></div>';
    });

    var advice = [
      '每天先做最难的一科，把精力最好的时段留给弱项。',
      '每个阶段结束用 30 分钟复盘，把未完成的任务顺延到缓冲时间。'
    ];
    if (/周末/.test(note)) advice.push('周末时间较少，可把周末任务压缩为 1 小时错题回顾。');
    if (/运动|锻炼|休息/.test(note)) advice.push('每天保留 30 分钟运动或放松，避免长时间久坐影响效率。');
    if (priority) advice.push('已优先安排《' + priority + '》，其每日时长比其他科目高约 60%。');
    html += '<div class="plan-advice"><strong>执行建议</strong>' + advice.map(function (a) { return '• ' + esc(a); }).join('<br>') + '</div>';

    $('#planResult').innerHTML = html;
    toast('计划已生成');
  }
  $('#planForm').addEventListener('submit', renderPlan);

  /* ---------- 提示词工坊 ---------- */
  function renderTemplates() {
    $('#templateList').innerHTML = D.promptTemplates.map(function (t) {
      return '<button class="template-item' + (t.id === state.selectedTemplate ? ' active' : '') + '" data-tpl="' + t.id + '">' +
        '<strong>' + esc(t.name) + '</strong><span>' + esc(t.desc) + '</span></button>';
    }).join('');
    var tpl = D.promptTemplates.filter(function (t) { return t.id === state.selectedTemplate; })[0];
    $('#promptFields').innerHTML = tpl.fields.map(function (f) {
      return '<label>' + esc(f.label) + '<input type="text" data-field="' + f.key + '" placeholder="' + esc(f.placeholder) + '"></label>';
    }).join('');
  }
  $('#templateList').addEventListener('click', function (e) {
    var t = e.target.closest('[data-tpl]');
    if (!t) return;
    state.selectedTemplate = t.dataset.tpl;
    renderTemplates();
  });
  $('#generatePrompt').addEventListener('click', function () {
    var tpl = D.promptTemplates.filter(function (t) { return t.id === state.selectedTemplate; })[0];
    var vars = {};
    $$('#promptFields input').forEach(function (input) { vars[input.dataset.field] = input.value.trim(); });
    state.currentPrompt = tpl.build(vars);
    $('#promptOutput').textContent = state.currentPrompt;
    toast('提示词已生成');
  });
  $('#copyPrompt').addEventListener('click', function () {
    if (!state.currentPrompt) { toast('请先生成提示词'); return; }
    var text = state.currentPrompt;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('已复制到剪贴板'); }, fallbackCopy);
    } else fallbackCopy();
    function fallbackCopy() {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); toast('已复制到剪贴板'); } catch (err) { toast('复制失败，请手动选择文本'); }
      document.body.removeChild(ta);
    }
  });
  $('#savePrompt').addEventListener('click', function () {
    if (!state.currentPrompt) { toast('请先生成提示词'); return; }
    var tpl = D.promptTemplates.filter(function (t) { return t.id === state.selectedTemplate; })[0];
    var time = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    state.prompts.unshift({ title: tpl.name + ' · ' + time, text: state.currentPrompt });
    renderPromptHistory();
    toast('已记入本轮记录');
  });
  function renderPromptHistory() {
    $('#promptCount').textContent = state.prompts.length + ' 条';
    $('#promptHistory').innerHTML = state.prompts.length
      ? state.prompts.map(function (p, i) {
          return '<div class="history-item" data-history="' + i + '"><strong>' + esc(p.title) + '</strong><p>' + esc(p.text) + '</p></div>';
        }).join('')
      : '<p class="muted">还没有记录。生成的提示词可在这里留档。</p>';
  }
  $('#promptHistory').addEventListener('click', function (e) {
    var t = e.target.closest('[data-history]');
    if (!t) return;
    state.currentPrompt = state.prompts[+t.dataset.history].text;
    $('#promptOutput').textContent = state.currentPrompt;
  });

  /* ---------- 启动 ---------- */
  renderHome();
  greet();
  renderFilters();
  renderResources();
  renderTemplates();
  renderPromptHistory();
})();
