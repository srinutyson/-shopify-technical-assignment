import { randomUUID } from 'node:crypto';
import { saveActivity } from './database.js';
import { normalizeSimulatedDeployment } from './deploymentValidation.js';

const DEPLOYMENT_TOPIC = 'deployment/simulated';

function isLoopbackAddress(address) {
  const normalized = String(address || '').toLowerCase().replace(/^::ffff:/, '');
  return normalized === '127.0.0.1' || normalized === '::1';
}

export function createSimulatedDeploymentHandler({ shopDomain }) {
  const normalizedShopDomain = String(shopDomain || '').trim().toLowerCase();

  return (req, res) => {
    // This is deliberately a local demo source, not a public Git provider webhook.
    // Keep it inaccessible through Cloudflare or any other non-local connection.
    if (!isLoopbackAddress(req.socket?.remoteAddress)) {
      return res.status(403).json({
        success: false,
        message: 'The simulated deployment source is available only from localhost.'
      });
    }

    let deployment;
    try {
      deployment = normalizeSimulatedDeployment(req.body);
    } catch (error) {
      return res.status(400).json({ success: false, message: error.message });
    }

    if (!normalizedShopDomain) {
      return res.status(500).json({ success: false, message: 'No connected Shopify store is configured.' });
    }

    const id = randomUUID();
    const occurredAt = new Date().toISOString();
    const eventId = `simulated-${id}`;
    const payload = {
      eventType: DEPLOYMENT_TOPIC,
      simulation: true,
      deploymentId: id,
      commitSha: deployment.commitSha,
      branch: deployment.branch,
      environment: deployment.environment,
      targetTheme: deployment.targetTheme,
      status: 'success',
      triggeredBy: 'Local Demo Pipeline',
      occurredAt
    };

    const activity = {
      id,
      shopDomain: normalizedShopDomain,
      webhookId: `simulated-delivery-${id}`,
      eventId,
      topic: DEPLOYMENT_TOPIC,
      category: 'Themes and code',
      action: 'deployed',
      resourceType: 'Theme deployment',
      resourceId: deployment.commitSha,
      resourceName: deployment.targetTheme,
      description: `Deployed theme "${deployment.targetTheme}" to ${deployment.environment} from branch ${deployment.branch} (${deployment.commitSha}).`,
      actorName: 'Local Demo Pipeline',
      actorType: 'Deployment pipeline',
      source: 'Simulated Git/CI deployment',
      occurredAt,
      receivedAt: new Date().toISOString(),
      apiVersion: null,
      beforeJson: null,
      afterJson: JSON.stringify({
        commitSha: deployment.commitSha,
        branch: deployment.branch,
        environment: deployment.environment,
        targetTheme: deployment.targetTheme,
        status: 'success',
        triggeredBy: 'Local Demo Pipeline'
      }),
      payloadJson: JSON.stringify(payload)
    };

    try {
      const result = saveActivity(activity);
      if (!result.inserted) {
        return res.status(200).json({ success: true, duplicate: true, data: { id } });
      }
      return res.status(201).json({
        success: true,
        message: 'Simulated deployment activity stored.',
        data: { id, ...payload, category: activity.category, action: activity.action }
      });
    } catch (error) {
      req.log?.error({ err: error }, 'Failed to persist simulated deployment activity');
      return res.status(500).json({ success: false, message: 'Could not persist deployment activity.' });
    }
  };
}
