import db from '../db.js';

const PROVIDERS = {
  mimo: {
    name: 'MiMo',
    url: 'https://api.xiaomimimo.com/v1/chat/completions',
    model: 'mimo-v2-flash',
    maxTokens: 4096,
  },
  deepseek: {
    name: 'DeepSeek',
    url: 'https://api.deepseek.com/v1/chat/completions',
    model: 'deepseek-chat',
    maxTokens: 4096,
  },
  Qwen: {
    name: 'Qwen',
    url: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
    model: 'qwen-plus',
    maxTokens: 4096,
  },
};

function getProvider(providerKey) {
  // Specific provider requested
  if (providerKey && PROVIDERS[providerKey]) {
    const row = db.prepare(
      'SELECT key, enabled FROM api_keys WHERE provider = ?'
    ).get(providerKey);
    if (row && row.key && row.enabled) {
      return { provider: providerKey, apiKey: row.key, ...PROVIDERS[providerKey] };
    }
    return null;
  }

  // No specific provider: pick first enabled one with a key
  for (const [key, config] of Object.entries(PROVIDERS)) {
    const row = db.prepare(
      'SELECT key, enabled FROM api_keys WHERE provider = ?'
    ).get(key);
    if (row && row.key && row.enabled) {
      return { provider: key, apiKey: row.key, ...config };
    }
  }

  return null;
}

export function getEnabledModels() {
  const models = [];
  for (const [key, config] of Object.entries(PROVIDERS)) {
    const row = db.prepare(
      'SELECT key, enabled FROM api_keys WHERE provider = ?'
    ).get(key);
    if (row && row.key && row.enabled) {
      models.push({ id: key, name: config.name, model: config.model });
    }
  }
  return models;
}

function buildMessages(historyMessages, userContent) {
  const messages = [];
  for (const msg of historyMessages) {
    if (msg.role === 'user' || msg.role === 'assistant') {
      messages.push({ role: msg.role, content: msg.content });
    }
  }
  messages.push({ role: 'user', content: userContent });
  return messages;
}

export async function* callAIStream(userContent, historyMessages, providerKey) {
  const provider = getProvider(providerKey);
  if (!provider) {
    yield { error: '没有可用的 AI 模型，请联系管理员在后台配置并开启 API Key' };
    return;
  }

  const messages = buildMessages(historyMessages, userContent);

  const response = await fetch(provider.url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${provider.apiKey}`,
    },
    body: JSON.stringify({
      model: provider.model,
      messages,
      max_tokens: provider.maxTokens,
      temperature: 0.8,
      stream: true,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    let errMsg;
    try {
      const errJson = JSON.parse(errText);
      errMsg = errJson.error?.message || errText;
    } catch {
      errMsg = errText;
    }
    yield { error: `${provider.name} API 错误 (${response.status}): ${errMsg}` };
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data: ')) continue;

        const data = trimmed.slice(6);
        if (data === '[DONE]') return;

        try {
          const json = JSON.parse(data);
          const token = json.choices?.[0]?.delta?.content;
          if (token) yield { token };
        } catch {
          // skip
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}
