class Html {
  static esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[char]));
  }

  static chip(attr, value, label, pressed) {
    return `<button type="button" data-${attr}="${Html.esc(value)}" aria-pressed="${pressed}">${Html.esc(label)}</button>`;
  }

  static search(key, value, placeholder, label) {
    return `<label class="search"><span class="visually-hidden">${Html.esc(label)}</span>
      <input type="search" data-query="${Html.esc(key)}" value="${Html.esc(value)}" placeholder="${Html.esc(placeholder)}" autocomplete="off"></label>`;
  }
}

class EndpointFlowView {
  constructor(app) {
    this.app = app;
  }

  html(endpoint) {
    const title = `<h3>${Html.esc(this.app.t('flow.title'))}</h3>`;
    if (!endpoint) return `${title}<p class="empty">${Html.esc(this.app.t('flow.hint'))}</p>`;
    return `${title}${this.#plain(endpoint)}${this.#trace(endpoint)}`;
  }

  #plain(endpoint) {
    const steps = endpoint.steps || [];
    const enter = steps[0] || { class: '', method: endpoint.handler, verb: endpoint.verb, path: endpoint.path };
    const calls = steps.filter((step) => step.kind === 'call');
    const publishes = steps.filter((step) => step.kind === 'publish');
    const guards = endpoint.logic?.guards || [];
    const parts = [`<h4>${Html.esc(this.app.t('flow.plainTitle'))}</h4>`];
    parts.push(`<p>${Html.esc(this.#fill('flow.plainLead', enter))}</p>`);
    if (calls[0]) parts.push(`<p>${Html.esc(this.#fill('flow.plainHand', calls[0]))}</p>`);
    if (guards.length) parts.push(this.#guards(guards));
    const actions = calls.slice(1).map((step) => this.#fill(`flow.actions.${this.#action(step.method)}`, step));
    const notes = publishes.map((step) => this.#line(step));
    const work = [...actions, ...notes];
    if (work.length) {
      parts.push(`<p>${Html.esc(this.app.t('flow.then'))}</p><ul>${work.map((line) => `<li>${Html.esc(line)}</li>`).join('')}</ul>`);
    } else if (!calls.length) {
      parts.push(`<p>${Html.esc(this.#fill('flow.alone', enter))}</p>`);
    }
    parts.push(`<p>${Html.esc(this.app.t('flow.returns'))}</p>`);
    return `<div class="flow-plain">${parts.join('')}</div>`;
  }

  #guards(guards) {
    const groups = [];
    for (const guard of guards) {
      const last = groups.at(-1);
      if (last && last.code === guard.code) last.messages.push(guard.message);
      else groups.push({ code: guard.code, messages: [guard.message] });
    }
    const blocks = groups.map((group) => {
      const label = this.app.t(`flow.codes.${group.code}`) || this.app.t('flow.codes.error');
      const items = group.messages.map((message) => `<li>${Html.esc(message)}</li>`).join('');
      return `<p>${Html.esc(label)}</p><ul>${items}</ul>`;
    }).join('');
    return `<p>${Html.esc(this.app.t('flow.refuses'))}</p>${blocks}`;
  }

  #trace(endpoint) {
    const heading = `<h4>${Html.esc(this.app.t('flow.stepsTitle'))}</h4>`;
    const steps = endpoint.steps || [];
    const further = steps.filter((step) => step.kind !== 'enter');
    if (!further.length) {
      const enter = steps[0] || { class: '', method: endpoint.handler };
      return `${heading}<p>${Html.esc(this.#fill('flow.alone', enter))}</p>`;
    }
    const items = steps.map((step) => `<li>${Html.esc(this.#line(step))}</li>`).join('');
    return `${heading}<ol>${items}</ol>`;
  }

  #action(method) {
    const name = method.toLowerCase();
    if (/^(create|save|insert|add|upsert|store)/.test(name)) return 'write';
    if (/^(find|get|list|search|read|load|fetch|count)/.test(name)) return 'read';
    if (/^(update|patch|set|mark|change|edit|rename)/.test(name)) return 'update';
    if (/^(delete|remove|drop|archive)/.test(name)) return 'remove';
    if (name.includes('index')) return 'index';
    if (/^(publish|emit)/.test(name)) return 'publish';
    if (/^(send|notify|mail)/.test(name)) return 'send';
    if (name.includes('invite')) return 'invite';
    if (/^(valid|assert|check|ensure|guard)/.test(name)) return 'check';
    return 'ask';
  }

  #line(step) {
    if (step.kind === 'call') {
      return this.#fill('flow.call', step);
    }
    if (step.kind === 'publish') {
      const who = (step.readers || []).join(', ');
      const queue = (step.queues || []).join(', ');
      if (!queue) return this.#fill('flow.publishBare', { ...step, who });
      return this.#fill('flow.publish', { ...step, who, queue });
    }
    return this.#fill('flow.enter', step);
  }

  #fill(path, values) {
    return this.app.t(path).replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');
  }
}

class CatalogPage {
  constructor(app) {
    this.app = app;
  }

  html() {
    if (this.app.section === 'services') return this.#services();
    return this.#catalog();
  }

  resultsHtml() {
    if (this.app.section === 'services') return this.cardsHtml();
    return this.tableHtml();
  }

  #services() {
    return `<p class="lede">${Html.esc(this.app.t('servicesLede'))}</p>
      <section class="glass panel">
        ${Html.search('services', this.app.queries.services, this.app.t('searchServices'), this.app.t('searchLabel'))}
        <div class="cards" id="results">${this.cardsHtml()}</div>
      </section>`;
  }

  #catalog() {
    const filter = this.app.filters[this.app.section];
    const kinds = ['all', 'http', 'grpc'].map((kind) => Html.chip('kind', kind, kind === 'all' ? this.app.t('all') : this.app.t(kind), filter.kind === kind)).join('');
    const verbs = ['all', 'GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((verb) =>
      Html.chip('verb', verb, verb === 'all' ? this.app.t('anyVerb') : verb, filter.verb === verb),
    ).join('');
    const jump = this.app.section === 'api' && this.app.node
      ? `<p><a href="map.html#${encodeURIComponent(this.app.node)}">${Html.esc(this.app.t('detail.openMap'))}</a></p>`
      : '';
    return `<section class="glass panel">
        <div class="toolbar">
          ${Html.search(this.app.section, this.app.queries[this.app.section], this.app.t('searchApi'), this.app.t('searchLabel'))}
          <div class="chips" role="group" aria-label="${Html.esc(this.app.t('kinds'))}">${kinds}</div>
          <div class="chips" role="group" aria-label="${Html.esc(this.app.t('verbs'))}">${verbs}</div>
          <button type="button" class="reset" data-reset>${Html.esc(this.app.t('reset'))}</button>
        </div>
        <p class="summary" id="summary">${Html.esc(this.app.summaryText())}</p>
        ${jump}
        <div class="table-scroll" id="results">${this.tableHtml()}</div>
        <section class="flow-read" id="flow" aria-live="polite">${this.app.flowView.html(this.app.selectedEndpoint())}</section>
      </section>`;
  }

  cardsHtml() {
    const query = this.app.queries.services.trim().toLowerCase();
    const ids = ['dream-frontend', 'dream-admin', 'nginx', 'dream-gw', ...this.app.model.services];
    const visible = [...new Set(ids)].filter((id) => {
      if (!query) return true;
      return `${id} ${this.app.copy().services[id] || ''}`.toLowerCase().includes(query);
    });
    if (!visible.length) return `<p class="empty">${Html.esc(this.app.t('empty'))}</p>`;
    return visible.map((id) => {
      const current = id === this.app.node ? ' aria-current="true"' : '';
      return `<a class="card" href="api.html#${encodeURIComponent(id)}"${current}><span>${Html.esc(id)}</span><small>${Html.esc(this.app.nodeMeta(id))}</small><p>${Html.esc(this.app.copy().services[id] || '')}</p></a>`;
    }).join('');
  }

  tableHtml() {
    const rows = this.app.visibleEndpoints();
    if (!rows.length) {
      const message = this.app.node === 'dream-frontend' || this.app.node === 'dream-admin' || this.app.node === 'nginx'
        ? this.app.t('emptyNode')
        : this.app.t('empty');
      return `<p class="empty">${Html.esc(message)}</p>`;
    }
    const head = ['method', 'path', 'service', 'handler'].map((key) => `<th>${Html.esc(this.app.t(`columns.${key}`))}</th>`).join('');
    const body = rows.map((endpoint) => {
      const name = endpoint.service || endpoint.package;
      const pressed = endpoint.id === this.app.flowId;
      const label = `${endpoint.verb} ${endpoint.path}, ${endpoint.handler}`;
      return `<tr data-flow="${Html.esc(endpoint.id)}" class="${pressed ? 'is-selected' : ''}"><td><button type="button" class="row-pick" data-flow="${Html.esc(endpoint.id)}" aria-pressed="${pressed}" aria-label="${Html.esc(label)}"><span class="badge ${Html.esc(endpoint.verb)}">${Html.esc(endpoint.verb)}</span></button></td><td class="path">${Html.esc(endpoint.path)}</td><td>${Html.esc(name)}</td><td><code>${Html.esc(endpoint.handler)}</code></td></tr>`;
    }).join('');
    return `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
  }
}

class LibraryPage {
  constructor(app) {
    this.app = app;
  }

  html() {
    const kind = this.app.section;
    const filters = kind === 'issues' ? this.#filters() : '';
    const reading = this.app.docId ? ' is-reading' : '';
    const file = kind === 'issues' ? 'issues.html' : 'plan.html';
    return `<div class="library${reading}">
      <section class="glass list-pane">
        ${filters}
        ${Html.search(kind, this.app.queries[kind], this.app.t('searchList'), this.app.t('searchLabel'))}
        <div class="list" id="results">${this.listHtml()}</div>
      </section>
      <div id="article">${this.articleHtml(file)}</div>
    </div>`;
  }

  listHtml() {
    const items = this.app.section === 'issues' ? this.app.visibleIssues() : this.app.visibleRoadmap();
    if (!items.length) return `<p class="empty">${Html.esc(this.app.t('empty'))}</p>`;
    const file = this.app.section === 'issues' ? 'issues.html' : 'plan.html';
    if (this.app.section === 'issues') return items.map((item) => this.#issue(item, file)).join('');
    return items.map((item) => this.#plan(item, file)).join('');
  }

  articleHtml(file) {
    const kind = this.app.section;
    const items = kind === 'issues' ? this.app.model.library.issues : this.app.model.library.roadmap;
    const item = items.find((entry) => entry.id === this.app.docId);
    const back = `<a class="back" href="${file}">${Html.esc(this.app.t('back'))}</a>`;
    if (!item) return `<article class="glass article">${back}<p class="empty">${Html.esc(this.app.t('choose'))}</p></article>`;
    if (kind === 'issues') {
      const bits = [item.severity, item.status].filter(Boolean).join(' · ');
      return `<article class="glass article">
        ${back}
        <p class="kicker">${Html.esc(this.app.t('issuesKicker'))}</p>
        <h2>${Html.esc(item.title)}</h2>
        <p class="muted">${Html.esc(bits)}</p>
        <p class="lede"><strong>${Html.esc(this.app.t('summary'))}.</strong> ${Html.esc(item.summary)}</p>
        <div class="prose">${item.html}</div>
      </article>`;
    }
    const intro = this.app.copy().roadmap[item.id] || { title: item.title, body: item.summary };
    return `<article class="glass article">
      ${back}
      <p class="kicker">${Html.esc(this.app.t('roadmapKicker'))}</p>
      <h2>${Html.esc(intro.title)}</h2>
      <p class="lede">${Html.esc(intro.body)}</p>
      <div class="prose">${item.html}</div>
    </article>`;
  }

  #filters() {
    const buckets = ['all', 'open', 'progress', 'fixed', 'note'].map((bucket) =>
      Html.chip('bucket', bucket, bucket === 'all' ? this.app.t('all') : this.app.t(`buckets.${bucket}`), this.app.issueStatus === bucket),
    ).join('');
    const severities = ['all', 'P0', 'P1', 'P2', 'P3'].map((severity) =>
      Html.chip('severity', severity, severity === 'all' ? this.app.t('all') : severity, this.app.issueSeverity === severity),
    ).join('');
    return `<div class="chip-row" role="group" aria-label="${Html.esc(this.app.t('status'))}">${buckets}</div>
      <div class="chip-row" role="group" aria-label="${Html.esc(this.app.t('severity'))}">${severities}</div>`;
  }

  #plan(item, file) {
    const intro = this.app.copy().roadmap[item.id];
    const title = intro?.title || item.title;
    const body = intro?.body || item.summary;
    const current = item.id === this.app.docId ? ' aria-current="true"' : '';
    return `<a class="item" href="${file}#${encodeURIComponent(item.id)}"${current}><strong>${Html.esc(item.id)} · ${Html.esc(title)}</strong><p class="clamp">${Html.esc(body)}</p></a>`;
  }

  #issue(item, file) {
    const bits = [item.id, item.severity, this.app.t(`buckets.${item.bucket}`)].filter(Boolean);
    const current = item.id === this.app.docId ? ' aria-current="true"' : '';
    return `<a class="item" href="${file}#${encodeURIComponent(item.id)}"${current}><strong>${Html.esc(bits.join(' · '))}</strong><span>${Html.esc(item.title)}</span><p class="clamp">${Html.esc(item.summary)}</p></a>`;
  }
}

class ServicePanel {
  constructor(app) {
    this.app = app;
    this.messages = new Map((app.model.messages || []).map((message) => [message.key, message]));
  }

  html(node) {
    if (!node) return '';
    if (node === 'dream-frontend' || node === 'dream-admin' || node === 'nginx') {
      return `<section class="glass detail"><p class="empty">${Html.esc(this.app.t('emptyNode'))}</p></section>`;
    }
    const packages = this.#packages(node);
    const modules = (this.app.model.modules || []).filter((item) => packages.has(item.package));
    const controllers = this.#controllers(node, packages);
    const services = [...new Set(modules.flatMap((item) => item.providers.filter((name) => name.endsWith('Service'))))].sort();
    const rpcs = (this.app.model.rpcs || []).filter((rpc) => rpc.service === node);
    const messages = this.#messageFlows(node, packages);
    if (!modules.length && !controllers.length && !rpcs.length && !messages.length) {
      return `<section class="glass detail"><p class="empty">${Html.esc(this.app.t('emptyNode'))}</p></section>`;
    }
    return `<section class="glass detail" aria-label="${Html.esc(node)}">
      <p class="kicker">${Html.esc(this.app.t('detail.modules'))}</p>
      <h2>${Html.esc(node)}</h2>
      <p class="muted">${Html.esc(this.app.nodeMeta(node))}</p>
      ${this.#modules(modules)}
      ${this.#controllerList(controllers)}
      ${this.#services(services)}
      ${this.#messages(node, packages, messages)}
      ${this.#rpcs(rpcs)}
    </section>`;
  }

  #packages(node) {
    const packages = new Set();
    for (const endpoint of this.app.model.endpoints) {
      if (endpoint.service === node || (endpoint.filters || []).includes(node)) {
        if (endpoint.package) packages.add(endpoint.package);
      }
    }
    return packages;
  }

  #controllers(node, packages) {
    return (this.app.model.controllers || [])
      .filter((controller) => packages.has(controller.package))
      .map((controller) => ({
        ...controller,
        methods: this.app.model.endpoints.filter((endpoint) =>
          endpoint.source === controller.file
          && (endpoint.service === node || (endpoint.filters || []).includes(node)),
        ),
      }))
      .filter((controller) => controller.methods.length);
  }

  #modules(modules) {
    if (!modules.length) return '';
    const cards = modules.map((item) => {
      const controllers = item.controllers.map((name) => `<li>${Html.esc(name)}</li>`).join('');
      const providers = item.providers.map((name) => `<li>${Html.esc(name)}</li>`).join('');
      return `<article class="module-card">
        <h3>${Html.esc(item.name)}</h3>
        <ul class="tree">
          <li>${Html.esc(this.app.t('detail.controllers'))}<ul>${controllers || `<li class="muted">${Html.esc(this.app.t('empty'))}</li>`}</ul></li>
          <li>${Html.esc(this.app.t('detail.providers'))}<ul>${providers || `<li class="muted">${Html.esc(this.app.t('empty'))}</li>`}</ul></li>
        </ul>
      </article>`;
    }).join('');
    return `<div class="module-board section-gap">${cards}</div>`;
  }

  #controllerList(controllers) {
    if (!controllers.length) return '';
    const blocks = controllers.map((controller) => {
      const methods = controller.methods.map((endpoint) =>
        `<li><span class="badge ${Html.esc(endpoint.verb)}">${Html.esc(endpoint.verb)}</span> <code>${Html.esc(endpoint.path)}</code> <span class="muted">${Html.esc(endpoint.handler)}</span></li>`,
      ).join('');
      return `<details class="rpc"><summary><strong>${Html.esc(controller.name)}</strong><span class="muted">${controller.methods.length}</span></summary><ul class="methods">${methods}</ul></details>`;
    }).join('');
    return `<div class="section-gap"><h3>${Html.esc(this.app.t('detail.controllers'))}</h3>${blocks}</div>`;
  }

  #messageFlows(node, packages) {
    const owns = (actor) => packages.has(actor.package) || (actor.services || []).includes(node);
    return (this.app.model.rabbit || []).filter((flow) =>
      flow.publishers.some(owns) || flow.routes.some((route) => route.readers.some(owns)),
    );
  }

  #messages(node, packages, flows) {
    if (!flows.length) return '';
    const owns = (actor) => packages.has(actor.package) || (actor.services || []).includes(node);
    const published = [];
    const read = [];
    for (const flow of flows) {
      for (const route of flow.routes) {
        if (!route.queue) continue;
        if (flow.publishers.some(owns)) {
          published.push(this.#line('detail.publishesLine', flow, route, route.readers));
        }
        if (route.readers.some(owns)) {
          read.push(this.#line('detail.readsLine', flow, route, flow.publishers));
        }
      }
    }
    return `<div class="section-gap"><h3>${Html.esc(this.app.t('detail.messages'))}</h3>${this.#messageList(this.app.t('detail.publishes'), published)}${this.#messageList(this.app.t('detail.reads'), read)}</div>`;
  }

  #messageList(title, lines) {
    if (!lines.length) return '';
    const items = lines.map((line) => `<li>${Html.esc(line)}</li>`).join('');
    return `<h4>${Html.esc(title)}</h4><ul class="message-list">${items}</ul>`;
  }

  #line(path, flow, route, actors) {
    return this.app.t(path).replace(/\{(\w+)\}/g, (_, key) => ({
      event: flow.event,
      exchange: flow.exchange,
      queue: route.queue,
      who: this.#who(actors),
    }[key] ?? ''));
  }

  #who(actors) {
    const names = [];
    for (const actor of actors || []) {
      const label = actor.services?.[0] || actor.class || actor.package;
      const text = actor.method ? `${label}.${actor.method}` : label;
      if (text && !names.includes(text)) names.push(text);
    }
    return names.join(', ');
  }

  #services(services) {
    if (!services.length) return '';
    const pills = services.map((name) => `<span class="pill">${Html.esc(name)}</span>`).join('');
    return `<div class="section-gap"><h3>${Html.esc(this.app.t('detail.services'))}</h3><div class="pills">${pills}</div></div>`;
  }

  #rpcs(rpcs) {
    if (!rpcs.length) return '';
    const blocks = rpcs.map((rpc) => {
      const request = this.messages.get(rpc.requestKey);
      const response = this.messages.get(rpc.responseKey);
      return `<details class="rpc">
        <summary><strong>${Html.esc(rpc.method)}</strong><span class="muted">${Html.esc(rpc.request)} → ${Html.esc(rpc.response)}</span></summary>
        <div class="split">
          ${this.#messageBlock(this.app.t('detail.request'), rpc.request, request)}
          ${this.#messageBlock(this.app.t('detail.response'), rpc.response, response)}
        </div>
      </details>`;
    }).join('');
    return `<div class="section-gap"><h3>${Html.esc(this.app.t('detail.calls'))}</h3>${blocks}</div>`;
  }

  #messageBlock(label, name, message) {
    const fields = message ? this.#fields(message.fields, new Set([message.key]), 0) : `<li class="muted">${Html.esc(name)}</li>`;
    return `<section><h4>${Html.esc(label)}</h4><p class="muted">${Html.esc(name)}</p><ul class="fields">${fields}</ul></section>`;
  }

  #fields(fields, seen, depth) {
    if (!fields?.length || depth > 4) return '';
    return fields.map((field) => {
      const repeated = field.repeated ? '[]' : '';
      const nested = this.messages.get(field.messageKey);
      let inner = '';
      if (nested && !seen.has(nested.key)) {
        const next = new Set(seen);
        next.add(nested.key);
        inner = `<details><summary>${Html.esc(nested.name)}</summary><ul class="fields">${this.#fields(nested.fields, next, depth + 1)}</ul></details>`;
      }
      return `<li><code>${Html.esc(field.name)}</code> <span class="muted">${Html.esc(field.type)}${repeated}</span>${inner}</li>`;
    }).join('');
  }
}

class FlowGraph {
  constructor(model) {
    this.model = model;
    this.nodes = [];
    this.edges = [];
    this.byId = new Map();
    this.seenEdges = new Set();
  }

  build() {
    this.#infrastructure();
    this.#services();
    for (const edge of this.model.edges || []) this.#link(edge.from, edge.to, 'link');
    this.#queues();
    this.#collections();
    this.#place();
    return this;
  }

  #infrastructure() {
    this.#add('dream-frontend', 'client', 'dream-frontend');
    this.#add('dream-admin', 'client', 'dream-admin');
    this.#add('nginx', 'proxy', 'nginx');
    this.#add('dream-gw', 'gateway', 'dream-gw');
  }

  #services() {
    for (const id of this.model.services || []) this.#add(id, 'service', id);
  }

  #queues() {
    for (const flow of this.model.rabbit || []) {
      for (const route of flow.routes || []) {
        if (!route.queue) continue;
        const id = `q:${route.queue}`;
        this.#add(id, 'queue', route.queue);
        const node = this.byId.get(id);
        node.exchange = flow.exchange || node.exchange || '';
        for (const actor of flow.publishers || []) {
          for (const service of actor.services || []) this.#link(service, id, 'rabbit');
        }
        for (const actor of route.readers || []) {
          for (const service of actor.services || []) this.#link(id, service, 'rabbit');
        }
      }
    }
  }

  #collections() {
    const owners = new Map();
    for (const endpoint of this.model.endpoints || []) {
      if (endpoint.kind !== 'grpc' || !endpoint.service || !endpoint.package) continue;
      const found = owners.get(endpoint.package) ?? new Set();
      found.add(endpoint.service);
      owners.set(endpoint.package, found);
    }
    for (const collection of this.model.collections || []) {
      const id = `c:${collection.id}`;
      this.#add(id, 'collection', collection.name);
      const node = this.byId.get(id);
      node.collectionId = collection.id;
      node.fieldCount = (collection.fields || []).length;
      for (const service of owners.get(collection.package) || []) this.#link(service, id, 'data');
    }
  }

  #add(id, kind, title) {
    if (this.byId.has(id)) return this.byId.get(id);
    const node = { id, kind, title, x: 0, y: 0, w: 220, h: 88, exchange: '', collectionId: '', fieldCount: 0 };
    this.nodes.push(node);
    this.byId.set(id, node);
    return node;
  }

  #link(from, to, kind) {
    if (!from || !to || from === to || !this.byId.has(from) || !this.byId.has(to)) return;
    const key = `${from}>${to}`;
    if (this.seenEdges.has(key)) return;
    this.seenEdges.add(key);
    this.edges.push({ from, to, kind });
  }

  #place() {
    const width = 220;
    const height = 88;
    const gapX = 72;
    const gapY = 18;
    const xOf = (column) => 28 + column * (width + gapX);
    const clients = ['dream-frontend', 'dream-admin'].map((id) => this.byId.get(id)).filter(Boolean);
    clients.forEach((node, index) => {
      node.x = xOf(0);
      node.y = 28 + index * (height + gapY);
    });
    const spine = 28 + Math.max(clients.length, 1) * (height + gapY);
    const mid = 28 + ((clients.length * (height + gapY) - gapY) - height) / 2;
    for (const [id, column] of [['nginx', 1], ['dream-gw', 2]]) {
      const node = this.byId.get(id);
      if (!node) continue;
      node.x = xOf(column);
      node.y = Math.max(28, mid);
    }
    const queues = new Map();
    const collections = new Map();
    for (const node of this.nodes) {
      if (node.kind === 'queue') this.#group(queues, this.#anchor(node.id, true), node);
      if (node.kind === 'collection') this.#group(collections, this.#anchor(node.id, false), node);
    }
    let y = spine + 20;
    for (const id of this.model.services || []) {
      const node = this.byId.get(id);
      if (!node) continue;
      const sideQueues = queues.get(id) || [];
      const sideCollections = collections.get(id) || [];
      const collectionRows = sideCollections.length ? Math.ceil(sideCollections.length / 2) : 0;
      const rowHeight = Math.max(
        height,
        sideQueues.length ? sideQueues.length * (height + gapY) - gapY : 0,
        collectionRows ? collectionRows * (height + gapY) - gapY : 0,
      );
      node.x = xOf(3);
      node.y = y;
      sideQueues.forEach((item, index) => {
        item.x = xOf(4);
        item.y = y + index * (height + gapY);
        item.placed = true;
      });
      sideCollections.forEach((item, index) => {
        item.x = xOf(5) + (index % 2) * (width + 16);
        item.y = y + Math.floor(index / 2) * (height + gapY);
        item.placed = true;
      });
      y += rowHeight + 32;
    }
    const loose = this.nodes.filter((node) => !node.placed && node.kind !== 'client' && node.kind !== 'proxy' && node.kind !== 'gateway' && node.kind !== 'service');
    loose.forEach((node, index) => {
      node.x = xOf(3) + (index % 3) * (width + 16);
      node.y = y + Math.floor(index / 3) * (height + gapY);
      node.placed = true;
    });
    for (const node of this.nodes) {
      if (node.kind === 'service' || node.kind === 'client' || node.kind === 'proxy' || node.kind === 'gateway') node.placed = true;
    }
  }

  #group(map, anchor, node) {
    if (!anchor || !this.byId.has(anchor) || this.byId.get(anchor).kind !== 'service') {
      const loose = map.get('') ?? [];
      loose.push(node);
      map.set('', loose);
      return;
    }
    const list = map.get(anchor) ?? [];
    list.push(node);
    map.set(anchor, list);
  }

  #anchor(id, preferReader) {
    if (preferReader) {
      const readers = this.edges.filter((edge) => edge.from === id && edge.kind === 'rabbit').map((edge) => edge.to);
      const publishers = this.edges.filter((edge) => edge.to === id && edge.kind === 'rabbit').map((edge) => edge.from);
      return readers.find((item) => this.#isService(item)) || publishers.find((item) => this.#isService(item)) || '';
    }
    const owners = this.edges.filter((edge) => edge.to === id && edge.kind === 'data').map((edge) => edge.from);
    return owners.find((item) => this.#isService(item)) || '';
  }

  #isService(id) {
    return this.byId.get(id)?.kind === 'service';
  }
}

class FlowCanvas {
  constructor(app) {
    this.app = app;
    this.graph = app.graph();
    this.x = 0;
    this.y = 0;
    this.scale = 1;
    this.ready = false;
    this.panning = false;
    this.moved = false;
  }

  html() {
    const nodes = this.graph.nodes.map((node) => this.#node(node)).join('');
    return `<div class="flow-viewport" id="flow-viewport" tabindex="0" role="application" aria-label="${Html.esc(this.app.t('nav.map'))}">
      <p class="visually-hidden" id="flow-help">${Html.esc(this.app.t('canvas.help'))}</p>
      <div class="flow-controls">
        <button type="button" class="reset" data-zoom="1.15" aria-label="${Html.esc(this.app.t('canvas.zoomIn'))}">+</button>
        <button type="button" class="reset" data-zoom="0.87" aria-label="${Html.esc(this.app.t('canvas.zoomOut'))}">−</button>
        <button type="button" class="reset" data-fit>${Html.esc(this.app.t('canvas.fit'))}</button>
      </div>
      <ul class="flow-legend">
        ${this.#swatch('service')}${this.#swatch('queue')}${this.#swatch('collection')}
      </ul>
      <div class="flow-world" id="flow-world">
        <svg class="edges" id="edges" aria-hidden="true"></svg>
        ${nodes}
      </div>
    </div>`;
  }

  mount() {
    this.viewport = document.getElementById('flow-viewport');
    this.world = document.getElementById('flow-world');
    if (!this.viewport || !this.world) return;
    this.#sizeWorld();
    this.#drawEdges();
    this.#bind();
    if (!this.ready) requestAnimationFrame(() => this.fit());
    else this.apply();
  }

  apply() {
    if (!this.world) return;
    this.world.style.transform = `translate(${this.x}px, ${this.y}px) scale(${this.scale})`;
  }

  fit() {
    if (!this.viewport) return;
    const bounds = this.#bounds();
    const pad = 36;
    const width = Math.max(this.viewport.clientWidth, 1);
    const height = Math.max(this.viewport.clientHeight, 1);
    const scale = width / (bounds.w + pad * 2);
    this.scale = Math.min(1, Math.max(0.45, scale));
    this.x = (width - bounds.w * this.scale) / 2 - bounds.x * this.scale;
    this.y = 20 - bounds.y * this.scale;
    this.ready = true;
    this.apply();
  }

  queueHtml(id) {
    const queue = id.slice(2);
    const lines = [];
    for (const flow of this.app.model.rabbit || []) {
      for (const route of flow.routes || []) {
        if (route.queue !== queue) continue;
        const readers = this.#names(route.readers);
        const publishers = this.#names(flow.publishers);
        lines.push(`<li><strong>${Html.esc(flow.event)}</strong> <span class="muted">${Html.esc(flow.exchange)}</span><div>${Html.esc(this.app.t('detail.publishes'))}: ${Html.esc(publishers)}</div><div>${Html.esc(this.app.t('detail.reads'))}: ${Html.esc(readers)}</div></li>`);
      }
    }
    return this.#detail(this.app.t('canvas.queue'), queue, `<ul class="message-list">${lines.join('') || `<li class="muted">${Html.esc(this.app.t('empty'))}</li>`}</ul>`);
  }

  collectionHtml(id) {
    const collection = (this.app.model.collections || []).find((item) => `c:${item.id}` === id);
    if (!collection) return '';
    const fields = (collection.fields || []).map((field) => `<li><code>${Html.esc(field.name)}</code> <span class="muted">${Html.esc(field.type)}</span></li>`).join('');
    const link = `<p><a href="database.html#${encodeURIComponent(collection.id)}">${Html.esc(this.app.t('canvas.openData'))}</a></p>`;
    const body = `${link}<ul class="fields">${fields}</ul>`;
    return this.#detail(this.app.t('canvas.collection'), collection.name, body, `${collection.package} · ${collection.className}`);
  }

  #detail(kicker, title, body, meta = '') {
    const note = meta ? `<p class="muted">${Html.esc(meta)}</p>` : '';
    return `<section class="glass detail"><p class="kicker">${Html.esc(kicker)}</p><h2>${Html.esc(title)}</h2>${note}${body}</section>`;
  }

  #names(actors) {
    const names = [];
    for (const actor of actors || []) {
      const label = actor.services?.[0] || actor.class || actor.package;
      const text = actor.method ? `${label}.${actor.method}` : label;
      if (text && !names.includes(text)) names.push(text);
    }
    return names.join(', ');
  }

  #node(node) {
    const selected = node.id === this.app.node;
    const related = this.app.node && this.app.related().has(node.id);
    const classes = ['node', 'flow-node', `kind-${node.kind}`, selected ? 'is-selected' : '', !selected && related ? 'is-related' : ''].filter(Boolean).join(' ');
    const meta = this.#meta(node);
    return `<button type="button" class="${classes}" data-node="${Html.esc(node.id)}" aria-pressed="${selected}" title="${Html.esc(node.title)}" style="left:${node.x}px;top:${node.y}px"><span class="kind-label">${Html.esc(this.app.t(`canvas.${this.#labelKey(node.kind)}`))}</span><span class="node-title">${Html.esc(node.title)}</span><small>${Html.esc(meta)}</small></button>`;
  }

  #labelKey(kind) {
    if (kind === 'queue') return 'queue';
    if (kind === 'collection') return 'collection';
    if (kind === 'client') return 'client';
    if (kind === 'proxy') return 'proxy';
    if (kind === 'gateway') return 'gateway';
    return 'service';
  }

  #meta(node) {
    if (node.kind === 'queue') return node.exchange || this.app.t('canvas.queue');
    if (node.kind === 'collection') return this.app.countPhrase(node.fieldCount, 'fields');
    return this.app.nodeMeta(node.id);
  }

  #swatch(kind) {
    return `<li><span class="swatch kind-${kind}" aria-hidden="true"></span>${Html.esc(this.app.t(`canvas.${kind}`))}</li>`;
  }

  #bind() {
    this.viewport.addEventListener('pointerdown', (event) => this.#down(event));
    this.viewport.addEventListener('pointermove', (event) => this.#move(event));
    this.viewport.addEventListener('pointerup', () => { this.panning = false; this.viewport.classList.remove('is-panning'); });
    this.viewport.addEventListener('pointercancel', () => { this.panning = false; });
    this.viewport.addEventListener('wheel', (event) => this.#wheel(event), { passive: false });
    this.viewport.addEventListener('keydown', (event) => this.#keys(event));
    this.viewport.addEventListener('click', (event) => this.#controls(event));
    this.viewport.addEventListener('click', (event) => {
      if (!this.moved) return;
      event.preventDefault();
      event.stopPropagation();
      this.moved = false;
    }, true);
  }

  #down(event) {
    if (event.button !== 0 || event.target.closest('.flow-controls, .flow-node')) return;
    this.panning = true;
    this.moved = false;
    this.start = { x: event.clientX, y: event.clientY, tx: this.x, ty: this.y };
    this.viewport.classList.add('is-panning');
    this.viewport.setPointerCapture(event.pointerId);
  }

  #move(event) {
    if (!this.panning || !this.start) return;
    const dx = event.clientX - this.start.x;
    const dy = event.clientY - this.start.y;
    if (Math.hypot(dx, dy) > 4) this.moved = true;
    this.x = this.start.tx + dx;
    this.y = this.start.ty + dy;
    this.apply();
  }

  #wheel(event) {
    event.preventDefault();
    const factor = event.deltaY < 0 ? 1.08 : 0.92;
    this.#zoomAt(factor, event.clientX, event.clientY);
  }

  #controls(event) {
    const zoom = event.target.closest('[data-zoom]');
    if (zoom) {
      event.stopPropagation();
      const rect = this.viewport.getBoundingClientRect();
      this.#zoomAt(Number(zoom.dataset.zoom), rect.left + rect.width / 2, rect.top + rect.height / 2);
      return;
    }
    if (event.target.closest('[data-fit]')) {
      event.stopPropagation();
      this.fit();
    }
  }

  #keys(event) {
    if (event.target !== this.viewport) return;
    const step = 48;
    if (event.key === 'ArrowLeft') this.x += step;
    else if (event.key === 'ArrowRight') this.x -= step;
    else if (event.key === 'ArrowUp') this.y += step;
    else if (event.key === 'ArrowDown') this.y -= step;
    else if (event.key === '+' || event.key === '=') this.#zoomAt(1.15, ...this.#center());
    else if (event.key === '-' || event.key === '_') this.#zoomAt(0.87, ...this.#center());
    else if (event.key === '0') this.fit();
    else return;
    event.preventDefault();
    this.apply();
  }

  #center() {
    const rect = this.viewport.getBoundingClientRect();
    return [rect.left + rect.width / 2, rect.top + rect.height / 2];
  }

  #zoomAt(factor, clientX, clientY) {
    const rect = this.viewport.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const next = Math.min(1.8, Math.max(0.12, this.scale * factor));
    const wx = (px - this.x) / this.scale;
    const wy = (py - this.y) / this.scale;
    this.scale = next;
    this.x = px - wx * next;
    this.y = py - wy * next;
    this.ready = true;
    this.apply();
  }

  #bounds() {
    let maxX = 1;
    let maxY = 1;
    let minX = 0;
    let minY = 0;
    for (const node of this.graph.nodes) {
      minX = Math.min(minX, node.x);
      minY = Math.min(minY, node.y);
      maxX = Math.max(maxX, node.x + node.w);
      maxY = Math.max(maxY, node.y + node.h);
    }
    return { x: minX, y: minY, w: maxX - minX + 48, h: maxY - minY + 48 };
  }

  #sizeWorld() {
    const bounds = this.#bounds();
    this.world.style.width = `${bounds.w + bounds.x}px`;
    this.world.style.height = `${bounds.h + bounds.y}px`;
  }

  #drawEdges() {
    const svg = document.getElementById('edges');
    if (!svg) return;
    const bounds = this.#bounds();
    const width = bounds.w + bounds.x;
    const height = bounds.h + bounds.y;
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    const selected = this.app.node;
    const paths = this.graph.edges.map((edge) => {
      const from = this.graph.byId.get(edge.from);
      const to = this.graph.byId.get(edge.to);
      if (!from || !to) return '';
      const x1 = from.x + from.w;
      const y1 = from.y + from.h / 2;
      const x2 = to.x;
      const y2 = to.y + to.h / 2;
      const mid = (x1 + x2) / 2;
      const active = selected && (edge.from === selected || edge.to === selected);
      const dim = selected && !active;
      const classes = [edge.kind, active ? 'is-active' : '', dim ? 'is-dim' : ''].filter(Boolean).join(' ');
      return `<path d="M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}" class="${classes}" marker-end="url(#arrow)"></path>`;
    }).join('');
    svg.innerHTML = `<defs><marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z"></path></marker></defs>${paths}`;
  }
}

class ArchitectureMap {
  constructor(app) {
    this.app = app;
    this.panel = new ServicePanel(app);
    this.canvas = new FlowCanvas(app);
  }

  html() {
    return `<p class="lede">${Html.esc(this.app.t('mapLede'))}</p>
      <section class="glass map" aria-label="${Html.esc(this.app.t('nav.map'))}">
        ${this.canvas.html()}
      </section>
      ${this.#detail()}
      ${this.app.catalog.html()}`;
  }

  mount() {
    this.canvas.mount();
  }

  #detail() {
    const id = this.app.node;
    if (!id) return '';
    if (id.startsWith('q:')) return this.canvas.queueHtml(id);
    if (id.startsWith('c:')) return this.canvas.collectionHtml(id);
    return this.panel.html(id);
  }
}

class DatabasePage {
  constructor(app) {
    this.app = app;
  }

  html() {
    const reading = this.app.docId ? ' is-reading' : '';
    return `<p class="lede">${Html.esc(this.app.t('data.lede'))}</p>
      <div class="library${reading}">
        <section class="glass list-pane">
          ${Html.search('database', this.app.queries.database, this.app.t('data.search'), this.app.t('searchLabel'))}
          <div class="list" id="results">${this.listHtml()}</div>
        </section>
        <div id="article">${this.articleHtml()}</div>
      </div>`;
  }

  listHtml() {
    const groups = new Map();
    for (const collection of this.#visible()) {
      const group = groups.get(collection.package) ?? [];
      group.push(collection);
      groups.set(collection.package, group);
    }
    if (!groups.size) return `<p class="empty">${Html.esc(this.app.t('empty'))}</p>`;
    let html = '';
    for (const [packageName, collections] of groups) {
      html += `<p class="group-label">${Html.esc(packageName)}</p>`;
      html += collections.map((collection) => {
        const current = collection.id === this.app.docId ? ' aria-current="true"' : '';
        const count = this.app.countPhrase(collection.fields.length, 'fields');
        return `<a class="item" href="database.html#${encodeURIComponent(collection.id)}"${current}><strong>${Html.esc(collection.name)}</strong><span>${Html.esc(collection.className)}</span><p class="clamp">${Html.esc(count)}</p></a>`;
      }).join('');
    }
    return html;
  }

  articleHtml() {
    const collection = (this.app.model.collections || []).find((item) => item.id === this.app.docId);
    const back = `<a class="back" href="database.html">${Html.esc(this.app.t('back'))}</a>`;
    if (!collection) {
      return `<article class="glass article">${back}<p class="empty">${Html.esc(this.app.t('data.choose'))}</p></article>`;
    }
    const services = (collection.services || []).map((name) => `<span class="pill">${Html.esc(name)}</span>`).join('');
    return `<article class="glass article">
      ${back}
      <p class="kicker">${Html.esc(this.app.t('data.kicker'))}</p>
      <h2>${Html.esc(collection.name)}</h2>
      <p class="muted">${Html.esc(collection.package)} · ${Html.esc(collection.className)}</p>
      <div class="relation">
        <span class="relation-name">${Html.esc(collection.name)}</span>
        <div class="pills">${services || `<span class="muted">${Html.esc(this.app.t('empty'))}</span>`}</div>
      </div>
      ${this.#json(collection)}
      <div class="table-scroll">${this.#table(collection.fields)}</div>
    </article>`;
  }

  #json(collection) {
    const open = this.app.jsonOpen;
    const text = JSON.stringify(this.#model(collection), null, 2);
    return `<div class="json-bar">
      <button type="button" class="reset" data-json aria-expanded="${open}" aria-controls="collection-json">${Html.esc(this.app.t('data.json'))}</button>
    </div>
    <section id="collection-json" class="json-panel" ${open ? '' : 'hidden'}>
      <div class="json-bar">
        <button type="button" class="reset" data-copy>${Html.esc(this.app.t('data.copy'))}</button>
        <p id="copy-status" class="muted" role="status"></p>
      </div>
      <pre class="json-view"><code>${Html.esc(text)}</code></pre>
    </section>`;
  }

  paintJson() {
    const panel = document.getElementById('collection-json');
    const button = document.querySelector('[data-json]');
    if (!panel || !button) return;
    const open = Boolean(this.app.jsonOpen);
    button.setAttribute('aria-expanded', String(open));
    panel.hidden = !open;
    if (open) panel.querySelector('[data-copy]')?.focus();
    else button.focus();
  }

  async copyJson() {
    const code = document.querySelector('#collection-json code');
    const status = document.getElementById('copy-status');
    if (!code || !status) return;
    const text = code.textContent || '';
    let copied = false;
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch {
      copied = this.#copySelection(code);
    }
    status.textContent = this.app.t(copied ? 'data.copied' : 'data.copyFailed');
  }

  #model(collection) {
    return {
      name: collection.name,
      package: collection.package,
      className: collection.className,
      schemaName: collection.schemaName,
      file: collection.file,
      services: collection.services,
      fields: collection.fields,
    };
  }

  #copySelection(code) {
    const range = document.createRange();
    range.selectNodeContents(code);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    let copied = false;
    try {
      copied = document.execCommand('copy');
    } catch {
      copied = false;
    }
    return copied;
  }

  #visible() {
    const query = this.app.queries.database.trim().toLowerCase();
    return (this.app.model.collections || []).filter((collection) => {
      if (!query) return true;
      const fields = this.#flat(collection.fields).map((field) => `${field.name} ${field.usedBy.join(' ')}`).join(' ');
      return `${collection.name} ${collection.package} ${collection.className} ${collection.services.join(' ')} ${fields}`.toLowerCase().includes(query);
    });
  }

  #flat(fields, prefix = '') {
    const rows = [];
    for (const field of fields || []) {
      const name = prefix ? `${prefix}.${field.name}` : field.name;
      rows.push({ ...field, label: name });
      rows.push(...this.#flat(field.embedded, name));
    }
    return rows;
  }

  #table(fields) {
    const head = ['field', 'type', 'required', 'usedBy'].map((key) => `<th>${Html.esc(this.app.t(`data.${key}`))}</th>`).join('');
    const body = this.#rows(fields, 0);
    return `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
  }

  #rows(fields, depth) {
    return (fields || []).map((field) => {
      const pads = depth ? ' class="nested"' : '';
      const flags = [
        field.required ? this.app.t('data.required') : this.app.t('data.optional'),
        field.index ? this.app.t('data.index') : '',
      ].filter(Boolean).join(' · ');
      const used = (field.usedBy || []).map((name) => `<span class="pill">${Html.esc(name)}</span>`).join(' ');
      const nested = field.embedded?.length ? `<div class="muted">${Html.esc(this.app.t('data.nested'))}</div>` : '';
      const row = `<tr${pads}><td><code>${Html.esc(field.name)}</code>${nested}</td><td>${Html.esc(field.type)}</td><td>${Html.esc(flags)}</td><td><div class="pills">${used}</div></td></tr>`;
      return row + this.#rows(field.embedded, depth + 1);
    }).join('');
  }
}

class MapApp {
  constructor(model) {
    this.model = model;
    this.lang = this.#initialLang();
    this.section = document.body.dataset.page || 'start';
    this.docId = '';
    this.node = '';
    this.filters = {
      map: { kind: 'all', verb: 'all' },
      api: { kind: 'all', verb: 'all' },
    };
    this.issueStatus = 'all';
    this.issueSeverity = 'all';
    this.queries = { map: '', api: '', services: '', issues: '', roadmap: '', database: '' };
    this.pendingFocus = false;
    this.flowId = '';
    this.jsonOpen = false;
    this.flowView = new EndpointFlowView(this);
    this.catalog = new CatalogPage(this);
    this.library = new LibraryPage(this);
    this.map = new ArchitectureMap(this);
    this.database = new DatabasePage(this);
    this.#bind();
    this.#readRoute();
    this.pendingFocus = Boolean(this.node || this.docId);
    this.render();
  }

  copy() {
    return this.model.copy[this.lang];
  }

  t(path) {
    let node = this.copy();
    for (const part of path.split('.')) node = node?.[part];
    return typeof node === 'string' ? node : '';
  }

  #initialLang() {
    try {
      const saved = localStorage.getItem('dream-system-map-lang');
      if (saved === 'en' || saved === 'ru' || saved === 'hy') return saved;
    } catch {
      return 'ru';
    }
    return 'ru';
  }

  #bind() {
    document.body.addEventListener('click', (event) => this.#onClick(event));
    document.body.addEventListener('input', (event) => this.#onInput(event));
    document.body.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      if (this.flowId) {
        this.flowId = '';
        this.#paintResults();
        return;
      }
      if (this.section === 'database' && this.jsonOpen) {
        this.jsonOpen = false;
        this.database.paintJson();
      }
    });
    window.addEventListener('hashchange', () => {
      this.#readRoute();
      this.pendingFocus = Boolean(this.node || this.docId);
      this.render();
    });
    window.addEventListener('resize', () => {
      if (this.section === 'map') this.map.canvas.apply();
    });
  }

  #onClick(event) {
    if (event.target.closest('[data-json]') && this.section === 'database') {
      this.jsonOpen = !this.jsonOpen;
      this.database.paintJson();
      return;
    }
    if (event.target.closest('[data-copy]') && this.section === 'database') {
      this.database.copyJson();
      return;
    }
    const flow = event.target.closest('[data-flow]');
    if (flow && (this.section === 'map' || this.section === 'api')) {
      const next = flow.dataset.flow;
      this.flowId = this.flowId === next ? '' : next;
      this.pendingFlowScroll = Boolean(this.flowId);
      this.#paintResults();
      return;
    }
    const jump = event.target.closest('[data-jump]');
    if (jump) {
      event.preventDefault();
      const id = jump.getAttribute('href').slice(1);
      document.getElementById(id)?.scrollIntoView({ behavior: this.#motion(), block: 'start' });
      return;
    }
    const lang = event.target.closest('[data-lang]');
    if (lang) {
      this.lang = lang.dataset.lang;
      try { localStorage.setItem('dream-system-map-lang', this.lang); } catch { /* keep the choice for this view */ }
      this.render();
      return;
    }
    const node = event.target.closest('[data-node]');
    if (node) {
      const next = this.node === node.dataset.node ? '' : node.dataset.node;
      if (next) location.hash = encodeURIComponent(next);
      else if (location.hash) location.hash = '';
      else this.render();
      return;
    }
    const kind = event.target.closest('[data-kind]');
    if (kind && this.filters[this.section]) {
      this.filters[this.section].kind = kind.dataset.kind;
      this.render();
      return;
    }
    const verb = event.target.closest('[data-verb]');
    if (verb && this.filters[this.section]) {
      this.filters[this.section].verb = verb.dataset.verb;
      this.render();
      return;
    }
    const bucket = event.target.closest('[data-bucket]');
    if (bucket) {
      this.issueStatus = bucket.dataset.bucket;
      this.render();
      return;
    }
    const severity = event.target.closest('[data-severity]');
    if (severity) {
      this.issueSeverity = severity.dataset.severity;
      this.render();
      return;
    }
    if (event.target.closest('[data-reset]')) {
      this.flowId = '';
      if (this.filters[this.section]) this.filters[this.section] = { kind: 'all', verb: 'all' };
      this.queries[this.section] = '';
      this.issueStatus = 'all';
      this.issueSeverity = 'all';
      if (location.hash) location.hash = '';
      else this.render();
    }
  }

  #onInput(event) {
    const key = event.target.dataset.query;
    if (!key) return;
    this.queries[key] = event.target.value;
    this.#paintResults();
  }

  #readRoute() {
    const id = decodeURIComponent(location.hash.replace(/^#/, ''));
    if (this.section === 'map' || this.section === 'api') {
      this.node = id;
      this.docId = '';
      this.flowId = '';
      return;
    }
    if (this.section === 'roadmap' || this.section === 'issues' || this.section === 'database') {
      this.docId = id;
      this.node = '';
      return;
    }
    this.node = '';
    this.docId = '';
  }

  render() {
    if ((this.section === 'map' || this.section === 'api') && this.flowId && !this.visibleEndpoints().some((endpoint) => endpoint.id === this.flowId)) {
      this.flowId = '';
    }
    document.documentElement.lang = this.lang;
    document.title = `${this.t('eyebrow')} — ${this.t('title')}`;
    const skip = document.querySelector('.skip');
    if (skip) skip.textContent = this.t('skip');
    document.getElementById('top').innerHTML = this.#headerHtml();
    document.getElementById('content').innerHTML = this.#sectionHtml();
    document.getElementById('foot').textContent = this.t('foot').replace('{date}', this.model.generatedOn);
    if (this.section === 'map') this.map.mount();
    const narrow = window.innerWidth < 960;
    if (narrow && this.docId) {
      document.getElementById('article')?.scrollIntoView({ behavior: this.#motion(), block: 'start' });
    }
    if (this.pendingFocus) {
      const heading = document.querySelector('#article h2') || document.querySelector('#service-panel h2') || document.querySelector('.detail h2');
      if (heading) {
        heading.setAttribute('tabindex', '-1');
        heading.focus();
      }
      this.pendingFocus = false;
    }
  }

  #paintResults() {
    if (this.flowId && !this.visibleEndpoints().some((endpoint) => endpoint.id === this.flowId)) this.flowId = '';
    const slot = document.getElementById('results');
    if (slot) slot.innerHTML = this.#resultsHtml();
    const summary = document.getElementById('summary');
    if (summary) summary.textContent = this.summaryText();
    const flow = document.getElementById('flow');
    if (flow) flow.innerHTML = this.flowView.html(this.selectedEndpoint());
    if (this.pendingFlowScroll && this.flowId && flow) {
      this.pendingFlowScroll = false;
      const rect = flow.getBoundingClientRect();
      if (rect.top > window.innerHeight - 120) {
        flow.scrollIntoView({ behavior: this.#motion(), block: 'start' });
      }
    }
  }

  #headerHtml() {
    const languages = ['en', 'ru', 'hy'].map((code) =>
      `<button type="button" data-lang="${code}" aria-pressed="${code === this.lang}">${code.toUpperCase()}</button>`,
    ).join('');
    const pages = [
      ['start', 'index.html'],
      ['map', 'map.html'],
      ['database', 'database.html'],
      ['services', 'services.html'],
      ['api', 'api.html'],
      ['product', 'product.html'],
      ['platform', 'platform.html'],
      ['roadmap', 'plan.html'],
      ['issues', 'issues.html'],
    ];
    const sections = pages.map(([id, href]) =>
      `<a href="${href}" ${id === this.section ? 'aria-current="page"' : ''}>${Html.esc(this.t(`nav.${id}`))}</a>`,
    ).join('');
    return `<div class="brandline"><div class="brand"><p class="eyebrow">${Html.esc(this.t('eyebrow'))}</p><h1>${Html.esc(this.t('title'))}</h1></div>
      <div class="lang" role="group" aria-label="${Html.esc(this.t('langLabel'))}">${languages}</div></div>
      <nav class="nav" aria-label="${Html.esc(this.t('navLabel'))}">${sections}</nav>`;
  }

  #sectionHtml() {
    if (this.section === 'start') return this.#startHtml();
    if (this.section === 'map') return this.map.html();
    if (this.section === 'api' || this.section === 'services') return this.catalog.html();
    if (this.section === 'product') return this.#singleHtml('product', this.model.library.product, this.copy().docs.product);
    if (this.section === 'platform') return this.#singleHtml('platform', this.model.library.platform, this.copy().docs.platform);
    if (this.section === 'roadmap' || this.section === 'issues') return this.library.html();
    if (this.section === 'database') return this.database.html();
    return '';
  }

  #startHtml() {
    const start = this.copy().start;
    const cycle = start.cycle.map((step) => `<li>${Html.esc(step)}</li>`).join('');
    return `<p class="lede">${Html.esc(start.lede)}</p>
      <section class="glass band">
        <h2>${Html.esc(start.productsHeading)}</h2>
        <div class="split">
          <article class="card"><span>${Html.esc(start.aygenTitle)}</span><p>${Html.esc(start.aygenBody)}</p></article>
          <article class="card"><span>${Html.esc(start.appTitle)}</span><p>${Html.esc(start.appBody)}</p></article>
        </div>
      </section>
      <section class="glass band">
        <h2>${Html.esc(start.cycleHeading)}</h2>
        <ol class="cycle">${cycle}</ol>
      </section>
      <section class="glass band">
        <h2>${Html.esc(start.readHeading)}</h2>
        <p>${Html.esc(start.readBody)}</p>
      </section>`;
  }

  #singleHtml(kickerKey, document, intro) {
    return `<article class="glass article">
      <p class="kicker">${Html.esc(this.t(`${kickerKey}Kicker`))}</p>
      <h2>${Html.esc(intro.title)}</h2>
      <p class="lede">${Html.esc(intro.body)}</p>
      <div class="prose">${document.html}</div>
    </article>`;
  }

  #resultsHtml() {
    if (this.section === 'map' || this.section === 'api') return this.catalog.tableHtml();
    if (this.section === 'services') return this.catalog.cardsHtml();
    if (this.section === 'issues' || this.section === 'roadmap') return this.library.listHtml();
    if (this.section === 'database') return this.database.listHtml();
    return '';
  }

  summaryText() {
    if (this.section !== 'map' && this.section !== 'api') return '';
    const visible = this.visibleEndpoints().length;
    const text = this.t('shown').replace('{visible}', String(visible)).replace('{total}', String(this.model.endpoints.length));
    if (this.annex(this.node)) return text;
    return this.node ? `${text} · ${this.node}` : text;
  }

  annex(id) {
    return Boolean(id && (id.startsWith('q:') || id.startsWith('c:')));
  }

  graph() {
    if (!this.flowGraph) this.flowGraph = new FlowGraph(this.model).build();
    return this.flowGraph;
  }

  visibleEndpoints() {
    const key = this.section === 'map' ? 'map' : 'api';
    const filter = this.filters[key] || { kind: 'all', verb: 'all' };
    const query = (this.queries[key] || '').trim().toLowerCase();
    return this.model.endpoints.filter((endpoint) => {
      if (this.node && !this.annex(this.node) && !(endpoint.filters || []).includes(this.node) && endpoint.service !== this.node) return false;
      if (filter.kind !== 'all' && endpoint.kind !== filter.kind) return false;
      if (filter.verb !== 'all' && endpoint.verb !== filter.verb) return false;
      if (!query) return true;
      return [endpoint.verb, endpoint.path, endpoint.service, endpoint.package, endpoint.handler].join(' ').toLowerCase().includes(query);
    });
  }

  visibleRoadmap() {
    const query = this.queries.roadmap.trim().toLowerCase();
    return this.model.library.roadmap.filter((item) => {
      if (!query) return true;
      const intro = this.copy().roadmap[item.id];
      return [item.id, item.title, item.summary, intro?.title, intro?.body].join(' ').toLowerCase().includes(query);
    });
  }

  visibleIssues() {
    const query = this.queries.issues.trim().toLowerCase();
    return this.model.library.issues.filter((item) => {
      if (this.issueStatus !== 'all' && item.bucket !== this.issueStatus) return false;
      if (this.issueSeverity !== 'all' && item.severity !== this.issueSeverity) return false;
      if (!query) return true;
      return [item.id, item.title, item.summary, item.status].join(' ').toLowerCase().includes(query);
    });
  }

  selectedEndpoint() {
    return this.model.endpoints.find((endpoint) => endpoint.id === this.flowId) || null;
  }

  related() {
    const related = new Set();
    if (!this.node) return related;
    related.add(this.node);
    for (const edge of this.graph().edges) {
      if (edge.from === this.node) related.add(edge.to);
      if (edge.to === this.node) related.add(edge.from);
    }
    return related;
  }

  nodeMeta(id) {
    if (id === 'dream-frontend' || id === 'dream-admin') return this.t('roles.client');
    if (id === 'nginx') return this.t('roles.proxy');
    return this.countPhrase(this.model.endpoints.filter((endpoint) => (endpoint.filters || []).includes(id) || endpoint.service === id).length);
  }

  countPhrase(amount, kind) {
    const words = kind === 'fields' ? this.copy().fields : this.copy().count;
    if (!words) return String(amount);
    if (this.lang === 'ru') {
      const mod10 = amount % 10;
      const mod100 = amount % 100;
      if (mod10 === 1 && mod100 !== 11) return `${amount} ${words.one}`;
      if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${amount} ${words.few}`;
      return `${amount} ${words.many}`;
    }
    if (this.lang === 'hy') return `${amount} ${words.one}`;
    return `${amount} ${amount === 1 ? words.one : words.many}`;
  }

  #motion() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  }
}

const model = globalThis.SYSTEM_MAP_MODEL;
new MapApp(model);
