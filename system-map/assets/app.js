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
    const steps = endpoint.steps || [];
    const further = steps.filter((step) => step.kind !== 'enter');
    if (!further.length) {
      const enter = steps[0] || { class: '', method: endpoint.handler };
      return `${title}<p>${Html.esc(this.#fill('flow.alone', { class: enter.class, method: enter.method }))}</p>`;
    }
    const items = steps.map((step) => `<li>${Html.esc(this.#line(step))}</li>`).join('');
    return `${title}<ol>${items}</ol>`;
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

class ArchitectureMap {
  constructor(app) {
    this.app = app;
    this.panel = new ServicePanel(app);
  }

  html() {
    return `<p class="lede">${Html.esc(this.app.t('mapLede'))}</p>
      <section class="glass map" aria-label="${Html.esc(this.app.t('nav.map'))}">
        <div class="stage" id="stage">
          <svg class="edges" id="edges" aria-hidden="true"></svg>
          ${this.#diagram()}
        </div>
      </section>
      ${this.panel.html(this.app.node)}
      ${this.app.catalog.html()}`;
  }

  #diagram() {
    const related = this.app.related();
    const clients = this.#node('dream-frontend', related) + this.#node('dream-admin', related);
    const services = this.app.model.services.map((id) => this.#node(id, related)).join('');
    return `<div class="layer" data-layer="clients">${clients}</div>
      <p class="flow">${Html.esc(this.app.t('layers.http'))}</p>
      <div class="layer" data-layer="proxy">${this.#node('nginx', related)}</div>
      <p class="flow">${Html.esc(this.app.t('layers.proxy'))}</p>
      <div class="layer" data-layer="gateway">${this.#node('dream-gw', related)}</div>
      <p class="flow">${Html.esc(this.app.t('layers.grpc'))}</p>
      <div class="services" data-layer="services">${services}</div>`;
  }

  #node(id, related) {
    const selected = id === this.app.node;
    const classes = ['node', selected ? 'is-selected' : '', !selected && this.app.node && related.has(id) ? 'is-related' : ''].filter(Boolean).join(' ');
    const blurb = this.app.copy().services[id] || '';
    return `<button type="button" class="${classes}" data-node="${Html.esc(id)}" aria-pressed="${selected}" title="${Html.esc(blurb)}"><span>${Html.esc(id)}</span><small>${Html.esc(this.app.nodeMeta(id))}</small></button>`;
  }

  drawEdges() {
    const stage = document.getElementById('stage');
    const svg = document.getElementById('edges');
    if (!stage || !svg) return;
    const origin = svg.getBoundingClientRect();
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    const boxes = new Map();
    for (const button of stage.querySelectorAll('[data-node]')) {
      const rect = button.getBoundingClientRect();
      boxes.set(button.dataset.node, {
        x: rect.left - origin.left + rect.width / 2,
        top: rect.top - origin.top,
        bottom: rect.bottom - origin.top,
      });
    }
    const selected = this.app.node;
    const paths = (this.app.model.edges || []).map((edge) => {
      const from = boxes.get(edge.from);
      const to = boxes.get(edge.to);
      if (!from || !to) return '';
      const y1 = from.bottom;
      const y2 = to.top;
      const mid = (y1 + y2) / 2;
      const active = selected && (edge.from === selected || edge.to === selected);
      const dim = selected && !active;
      const classes = [active ? 'is-active' : '', dim ? 'is-dim' : ''].filter(Boolean).join(' ');
      return `<path d="M ${from.x} ${y1} C ${from.x} ${mid}, ${to.x} ${mid}, ${to.x} ${y2}" class="${classes}"></path>`;
    }).join('');
    svg.innerHTML = paths;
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
      <div class="table-scroll">${this.#table(collection.fields)}</div>
    </article>`;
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
      if (event.key !== 'Escape' || !this.flowId) return;
      this.flowId = '';
      this.#paintResults();
    });
    window.addEventListener('hashchange', () => {
      this.#readRoute();
      this.pendingFocus = Boolean(this.node || this.docId);
      this.render();
    });
    window.addEventListener('resize', () => {
      if (this.section === 'map') this.map.drawEdges();
    });
  }

  #onClick(event) {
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
    if (this.section === 'map') {
      this.map.drawEdges();
      requestAnimationFrame(() => this.map.drawEdges());
    }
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
    return this.node ? `${text} · ${this.node}` : text;
  }

  visibleEndpoints() {
    const key = this.section === 'map' ? 'map' : 'api';
    const filter = this.filters[key] || { kind: 'all', verb: 'all' };
    const query = (this.queries[key] || '').trim().toLowerCase();
    return this.model.endpoints.filter((endpoint) => {
      if (this.node && !(endpoint.filters || []).includes(this.node) && endpoint.service !== this.node) return false;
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
    for (const edge of this.model.edges) {
      if (edge.from === this.node) related.add(edge.to);
      if (edge.to === this.node) related.add(edge.from);
    }
    const packages = this.#packagesOf(this.node);
    const owns = (actor) => packages.has(actor.package) || (actor.services || []).includes(this.node);
    for (const flow of this.model.rabbit || []) {
      const actors = [...flow.publishers, ...flow.routes.flatMap((route) => route.readers)];
      if (!actors.some(owns)) continue;
      for (const actor of actors) {
        if (owns(actor)) continue;
        for (const service of actor.services || []) related.add(service);
      }
    }
    return related;
  }

  #packagesOf(node) {
    const packages = new Set();
    for (const endpoint of this.model.endpoints) {
      if (endpoint.service === node || (endpoint.filters || []).includes(node)) {
        if (endpoint.package) packages.add(endpoint.package);
      }
    }
    return packages;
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
