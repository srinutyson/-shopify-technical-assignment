const state = { page: 1, totalPages: 1, total: 0, items: [] };
const $ = (id) => document.getElementById(id);
const dateFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short'
});

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function formatIst(value) {
  if (!value) return 'Unavailable';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Unavailable' : `${dateFormatter.format(date)} IST`;
}

function filterParams(includePaging = true) {
  const params = new URLSearchParams();
  if (includePaging) {
    params.set('page', String(state.page));
    params.set('limit', '25');
  }
  for (const [key, elementId] of [
    ['store', 'store-filter'], ['category', 'category-filter'],
    ['action', 'action-filter'], ['actorType', 'actor-type-filter'],
    ['search', 'search-filter']
  ]) {
    const value = $(elementId).value.trim();
    if (value) params.set(key, value);
  }
  for (const [key, elementId] of [['from', 'from-filter'], ['to', 'to-filter']]) {
    const value = $(elementId).value;
    if (value) params.set(key, new Date(value).toISOString());
  }
  return params;
}

async function loadStores() {
  const response = await fetch('/api/stores');
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error('Could not load connected stores.');
  $('store-filter').innerHTML = '<option value="">All stores</option>' + result.data
    .map((store) => `<option value="${escapeHtml(store.shopDomain)}">${escapeHtml(store.storeName)}</option>`)
    .join('');
}

async function loadActivities() {
  const rows = $('activity-rows');
  rows.innerHTML = '<tr><td colspan="7" class="empty-state">Loading activities…</td></tr>';
  try {
    const query = filterParams(true).toString();
    const summaryQuery = filterParams(false).toString();
    const [activityResponse, summaryResponse] = await Promise.all([
      fetch(`/api/activities?${query}`),
      fetch(`/api/activities/summary?${summaryQuery}`)
    ]);
    const [result, summary] = await Promise.all([activityResponse.json(), summaryResponse.json()]);
    if (!activityResponse.ok || !result.success) throw new Error(result.message || 'Could not load activities.');
    if (!summaryResponse.ok || !summary.success) throw new Error(summary.message || 'Could not load activity summary.');

    state.items = result.items;
    state.total = result.total;
    state.totalPages = Math.max(1, result.totalPages);
    $('total-count').textContent = summary.data.totalActivities;
    $('store-count').textContent = summary.data.connectedStores;
    $('unknown-count').textContent = summary.data.unknownActors;
    $('pagination-label').textContent = `Page ${state.page} of ${state.totalPages}`;
    $('previous-page').disabled = state.page <= 1;
    $('next-page').disabled = state.page >= state.totalPages;

    if (!result.items.length) {
      rows.innerHTML = '<tr><td colspan="7" class="empty-state">No activity matches these filters. Generate a supported change in Shopify to populate the log.</td></tr>';
      return;
    }

    rows.innerHTML = result.items.map((item) => `
      <tr>
        <td><span class="activity-title">${escapeHtml(item.description)}</span><span class="resource-name">${escapeHtml(item.resourceType)} · ${escapeHtml(item.resourceId || 'ID unavailable')}</span></td>
        <td><span class="store-name">${escapeHtml(item.storeName)}</span><div class="domain">${escapeHtml(item.shopDomain)}</div></td>
        <td><span class="pill">${escapeHtml(item.category)}</span></td>
        <td class="actor-unknown">${escapeHtml(item.actorName)}<div class="domain">${escapeHtml(item.actorType)}</div></td>
        <td>${escapeHtml(item.source)}</td>
        <td class="time">${escapeHtml(formatIst(item.occurredAt))}</td>
        <td><button class="view-link" data-id="${escapeHtml(item.id)}" type="button">Details</button></td>
      </tr>`).join('');
  } catch (error) {
    rows.innerHTML = `<tr><td colspan="7" class="empty-state">${escapeHtml(error.message)}</td></tr>`;
  }
}

function detailField(label, value) {
  return `<div class="detail-field"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value || 'Unavailable')}</strong></div>`;
}

async function showDetails(id) {
  const response = await fetch(`/api/activities/${encodeURIComponent(id)}`);
  const result = await response.json();
  if (!response.ok || !result.success) return;
  const item = result.data;
  const isShopifyWebhook = String(item.source || '').toLowerCase().includes('shopify webhook');
  const payloadKind = isShopifyWebhook ? 'webhook' : 'event';
  const unavailableBefore = 'Not supplied by this event source. No previous values are inferred.';
  $('detail-title').textContent = item.description;
  $('detail-content').innerHTML = `
    <div class="detail-grid">
      ${detailField('Store', `${item.storeName} (${item.shopDomain})`)}
      ${detailField('Activity', `${item.category} · ${item.action}`)}
      ${detailField('Resource', `${item.resourceType} · ${item.resourceName || item.resourceId}`)}
      ${detailField('Actor', `${item.actorName} · ${item.actorType}`)}
      ${detailField('Source', item.source)}
      ${detailField('Occurred at', formatIst(item.occurredAt))}
      ${detailField('Received at', formatIst(item.receivedAt))}
      ${detailField('Source event type', item.topic)}
      ${detailField(isShopifyWebhook ? 'Webhook delivery ID' : 'Event / ingestion ID', item.webhookId)}
      ${detailField(isShopifyWebhook ? 'Shopify event ID' : 'Source event ID', item.eventId)}
      ${detailField('API version', item.apiVersion || (isShopifyWebhook ? 'Unavailable' : 'Not applicable'))}
    </div>
    <section class="json-block"><h3>Before values</h3><pre>${item.before ? escapeHtml(JSON.stringify(item.before, null, 2)) : unavailableBefore}</pre></section>
    <section class="json-block"><h3>Values in event payload</h3><pre>${escapeHtml(JSON.stringify(item.after, null, 2))}</pre></section>
    <section class="json-block"><h3>Raw ${payloadKind} payload</h3><pre>${escapeHtml(JSON.stringify(item.payload, null, 2))}</pre></section>
  `;
  $('activity-dialog').showModal();
}

$('apply-filters').addEventListener('click', () => { state.page = 1; loadActivities(); });
$('refresh-button').addEventListener('click', () => loadActivities());
$('previous-page').addEventListener('click', () => { if (state.page > 1) { state.page -= 1; loadActivities(); } });
$('next-page').addEventListener('click', () => { if (state.page < state.totalPages) { state.page += 1; loadActivities(); } });
$('activity-rows').addEventListener('click', (event) => {
  const button = event.target.closest('[data-id]');
  if (button) showDetails(button.dataset.id);
});
$('close-dialog').addEventListener('click', () => $('activity-dialog').close());

$('deployment-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = $('deployment-submit');
  const status = $('deployment-status');
  button.disabled = true;
  status.textContent = 'Recording simulated deployment…';

  const payload = {
    commitSha: $('deployment-commit').value.trim(),
    branch: $('deployment-branch').value.trim(),
    environment: $('deployment-environment').value,
    targetTheme: $('deployment-theme').value.trim()
  };

  try {
    const response = await fetch('/api/deployments/simulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const result = await response.json();
    if (!response.ok || !result.success) {
      throw new Error(result.message || 'Could not record simulated deployment.');
    }

    status.textContent = `Recorded deployment ${result.data.commitSha} for ${result.data.targetTheme}.`;
    $('category-filter').value = 'Themes and code';
    $('action-filter').value = 'deployed';
    $('actor-type-filter').value = 'Deployment pipeline';
    state.page = 1;
    await loadActivities();
  } catch (error) {
    status.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});


(async function initialize() {
  try {
    await loadStores();
    await loadActivities();
  } catch (error) {
    $('activity-rows').innerHTML = `<tr><td colspan="7" class="empty-state">${escapeHtml(error.message)}</td></tr>`;
  }
})();
