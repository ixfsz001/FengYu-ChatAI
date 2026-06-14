import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import client from '../api/client';
import './AdminPage.css';

interface UserRecord {
  id: number;
  username: string;
  role: string;
  credits: number;
  conversationCount: number;
  created_at: string;
}

interface ApiKeyRecord {
  id: number;
  provider: string;
  key: string;
  masked: string;
  hasKey: boolean;
  enabled: boolean;
  updated_at: string;
}

interface ModelRate {
  id: number;
  provider: string;
  credits_per_1k: number;
}

export default function AdminPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [users, setUsers] = useState<UserRecord[]>([]);
  const [apiKeys, setApiKeys] = useState<ApiKeyRecord[]>([]);
  const [rates, setRates] = useState<ModelRate[]>([]);
  const [tab, setTab] = useState<'users' | 'apikeys' | 'rates'>('users');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Edit user modal
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null);
  const [editUsername, setEditUsername] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [editRole, setEditRole] = useState('user');

  // Credit modal
  const [creditUser, setCreditUser] = useState<UserRecord | null>(null);
  const [creditAmount, setCreditAmount] = useState('');

  // API key edit
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [keyValue, setKeyValue] = useState('');

  // Rate edit
  const [editingRate, setEditingRate] = useState<string | null>(null);
  const [rateValue, setRateValue] = useState('');

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [usersRes, keysRes, ratesRes] = await Promise.all([
        client.get('/admin/users'),
        client.get('/admin/api-keys'),
        client.get('/admin/model-rates'),
      ]);
      setUsers(usersRes.data.users);
      setApiKeys(keysRes.data.apiKeys);
      setRates(ratesRes.data.rates);
    } catch (err: any) {
      setError(err.response?.data?.error || '加载数据失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user?.role !== 'admin') {
      navigate('/');
      return;
    }
    loadData();
  }, [user, navigate, loadData]);

  const handleDeleteUser = async (id: number, username: string) => {
    if (!confirm(`确定要删除用户"${username}"吗？该用户的所有对话数据也将被删除。`)) return;
    try {
      await client.delete(`/admin/users/${id}`);
      setUsers((prev) => prev.filter((u) => u.id !== id));
    } catch (err: any) {
      alert(err.response?.data?.error || '删除失败');
    }
  };

  const handleEditUser = (u: UserRecord) => {
    setEditingUser(u);
    setEditUsername(u.username);
    setEditPassword('');
    setEditRole(u.role);
  };

  const handleSaveUser = async () => {
    if (!editingUser) return;
    try {
      const body: Record<string, string> = {};
      if (editUsername !== editingUser.username) body.username = editUsername;
      if (editPassword) body.password = editPassword;
      if (editRole !== editingUser.role) body.role = editRole;

      if (Object.keys(body).length === 0) {
        setEditingUser(null);
        return;
      }

      const { data } = await client.patch(`/admin/users/${editingUser.id}`, body);
      setUsers((prev) =>
        prev.map((u) => (u.id === editingUser.id ? { ...u, ...data.user } : u))
      );
      setEditingUser(null);
    } catch (err: any) {
      alert(err.response?.data?.error || '修改失败');
    }
  };

  const handleCreditAdjust = (u: UserRecord) => {
    setCreditUser(u);
    setCreditAmount('');
  };

  const handleCreditSave = async () => {
    if (!creditUser) return;
    const amt = Number(creditAmount);
    if (isNaN(amt) || amt === 0) {
      alert('请输入有效的调整金额');
      return;
    }
    try {
      const { data } = await client.patch(`/admin/users/${creditUser.id}/credits`, {
        amount: amt,
      });
      setUsers((prev) =>
        prev.map((u) => (u.id === creditUser.id ? { ...u, credits: data.user.credits } : u))
      );
      setCreditUser(null);
    } catch (err: any) {
      alert(err.response?.data?.error || '调整失败');
    }
  };

  const handleEditKey = (provider: string) => {
    const k = apiKeys.find((a) => a.provider === provider);
    setEditingKey(provider);
    setKeyValue(k?.key || '');
  };

  const handleSaveKey = async (forceValue?: string) => {
    if (!editingKey) return;
    const val = forceValue !== undefined ? forceValue : keyValue;
    try {
      const { data } = await client.put(`/admin/api-keys/${editingKey}`, { key: val });
      setApiKeys((prev) =>
        prev.map((k) => (k.provider === editingKey ? data.apiKey : k))
      );
      setEditingKey(null);
    } catch (err: any) {
      alert(err.response?.data?.error || '保存失败');
    }
  };

  const handleToggleKey = async (provider: string) => {
    const k = apiKeys.find((a) => a.provider === provider);
    if (!k) return;
    try {
      const { data } = await client.patch(`/admin/api-keys/${provider}`, {
        enabled: !k.enabled,
      });
      setApiKeys((prev) =>
        prev.map((a) => (a.provider === provider ? data.apiKey : a))
      );
    } catch (err: any) {
      alert(err.response?.data?.error || '操作失败');
    }
  };

  const handleEditRate = (provider: string) => {
    const r = rates.find((a) => a.provider === provider);
    setEditingRate(provider);
    setRateValue(String(r?.credits_per_1k ?? 10));
  };

  const handleSaveRate = async () => {
    if (!editingRate) return;
    try {
      const { data } = await client.put(`/admin/model-rates/${editingRate}`, {
        credits_per_1k: Number(rateValue),
      });
      setRates((prev) =>
        prev.map((r) => (r.provider === editingRate ? data.rate : r))
      );
      setEditingRate(null);
    } catch (err: any) {
      alert(err.response?.data?.error || '保存失败');
    }
  };

  const providerLabels: Record<string, string> = {
    mimo: '小米 MiMo',
    deepseek: 'DeepSeek',
    Qwen: 'Qwen',
  };

  if (loading) return <div className="admin-loading">加载中...</div>;

  return (
    <div className="admin-page">
      <aside className="admin-sidebar">
        <div className="admin-sidebar-header" onClick={() => navigate('/')}>
          <img src="/logo.png" alt="logo" className="admin-logo" />
          <span className="admin-logo-text">枫雨在线</span>
        </div>

        <nav className="admin-nav">
          <button
            className={`admin-nav-item${tab === 'users' ? ' active' : ''}`}
            onClick={() => setTab('users')}
          >
            用户管理
          </button>
          <button
            className={`admin-nav-item${tab === 'apikeys' ? ' active' : ''}`}
            onClick={() => setTab('apikeys')}
          >
            API Key 配置
          </button>
          <button
            className={`admin-nav-item${tab === 'rates' ? ' active' : ''}`}
            onClick={() => setTab('rates')}
          >
            模型费率
          </button>
        </nav>

        <div className="admin-sidebar-footer">
          <div className="admin-user-info">
            <span className="admin-user-badge">管理员</span>
            <span>{user?.username}</span>
          </div>
          <button className="admin-logout-btn" onClick={() => { logout(); navigate('/login'); }}>
            退出登录
          </button>
          <button className="admin-back-btn" onClick={() => navigate('/')}>
            返回对话
          </button>
        </div>
      </aside>

      <main className="admin-main">
        {error && <div className="admin-error">{error}</div>}

        {tab === 'users' && (
          <div className="admin-section">
            <h2>用户管理</h2>
            <table className="admin-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>用户名</th>
                  <th>角色</th>
                  <th>积分</th>
                  <th>对话数</th>
                  <th>注册时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>{u.id}</td>
                    <td>{u.username}</td>
                    <td>
                      <span className={`role-tag${u.role === 'admin' ? ' admin' : ''}`}>
                        {u.role === 'admin' ? '管理员' : '用户'}
                      </span>
                    </td>
                    <td className="credits-cell">{u.credits}</td>
                    <td>{u.conversationCount}</td>
                    <td>{new Date(u.created_at).toLocaleDateString('zh-CN')}</td>
                    <td className="admin-actions">
                      <button className="admin-btn" onClick={() => handleCreditAdjust(u)}>
                        积分
                      </button>
                      <button className="admin-btn edit" onClick={() => handleEditUser(u)}>
                        编辑
                      </button>
                      <button
                        className="admin-btn delete"
                        onClick={() => handleDeleteUser(u.id, u.username)}
                      >
                        删除
                      </button>
                    </td>
                  </tr>
                ))}
                {users.length === 0 && (
                  <tr>
                    <td colSpan={7} className="empty-cell">暂无用户</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'rates' && (
          <div className="admin-section">
            <h2>模型费率配置</h2>
            <p className="admin-hint">设置每个模型每 1000 字符消耗的积分数。用户消息和 AI 回复字符数合计后按此费率扣减。</p>
            <div className="apikey-list">
              {rates.map((r) => (
                <div key={r.id} className="apikey-card">
                  <div className="apikey-info">
                    <h3>{providerLabels[r.provider] || r.provider}</h3>
                    <p className="apikey-status">
                      每 1000 字符消耗 <strong>{r.credits_per_1k}</strong> 积分
                    </p>
                  </div>
                  <button className="admin-btn edit" onClick={() => handleEditRate(r.provider)}>
                    修改
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'apikeys' && (
          <div className="admin-section">
            <h2>API Key 配置</h2>
            <p className="admin-hint">配置后，所有用户的 AI 对话将使用对应的 API Key。</p>
            <div className="apikey-list">
              {apiKeys.map((k) => (
                <div key={k.id} className="apikey-card">
                  <div className="apikey-info">
                    <h3>{providerLabels[k.provider] || k.provider}</h3>
                    <p className="apikey-status">
                      {k.hasKey ? (
                        <>
                          <span className="status-dot set" />
                          已配置 ({k.masked})
                        </>
                      ) : (
                        <>
                          <span className="status-dot unset" />
                          未配置
                        </>
                      )}
                    </p>
                    {k.updated_at && k.hasKey && (
                      <p className="apikey-time">
                        更新于 {new Date(k.updated_at).toLocaleString('zh-CN')}
                      </p>
                    )}
                  </div>
                  <div className="apikey-actions">
                    <label className="toggle-label">
                      <span className="toggle-text">{k.enabled ? '已开启' : '已关闭'}</span>
                      <button
                        className={`toggle-switch${k.enabled ? ' on' : ''}`}
                        onClick={() => handleToggleKey(k.provider)}
                        disabled={!k.hasKey}
                        title={!k.hasKey ? '请先设置 API Key' : ''}
                      >
                        <span className="toggle-knob" />
                      </button>
                    </label>
                    <button className="admin-btn edit" onClick={() => handleEditKey(k.provider)}>
                      {k.hasKey ? '修改' : '设置'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Edit User Modal */}
      {editingUser && (
        <div className="modal-overlay" onClick={() => setEditingUser(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>编辑用户：{editingUser.username}</h3>
            <div className="login-field">
              <label>用户名</label>
              <input value={editUsername} onChange={(e) => setEditUsername(e.target.value)} />
            </div>
            <div className="login-field">
              <label>新密码（留空不修改）</label>
              <input
                type="password"
                value={editPassword}
                onChange={(e) => setEditPassword(e.target.value)}
                placeholder="留空则不修改密码"
              />
            </div>
            <div className="login-field">
              <label>角色</label>
              <select value={editRole} onChange={(e) => setEditRole(e.target.value)}>
                <option value="user">用户</option>
                <option value="admin">管理员</option>
              </select>
            </div>
            <div className="modal-actions">
              <button className="admin-btn edit" onClick={handleSaveUser}>保存</button>
              <button className="admin-btn" onClick={() => setEditingUser(null)}>取消</button>
            </div>
          </div>
        </div>
      )}

      {/* Credit Adjustment Modal */}
      {creditUser && (
        <div className="modal-overlay" onClick={() => setCreditUser(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>调整积分：{creditUser.username}</h3>
            <p className="credit-info">
              当前积分：<strong>{creditUser.credits}</strong>
            </p>
            <div className="login-field">
              <label>调整金额（正数增加，负数减少）</label>
              <input
                type="number"
                value={creditAmount}
                onChange={(e) => setCreditAmount(e.target.value)}
                placeholder="例如：100 或 -50"
              />
            </div>
            <div className="credit-quick-actions">
              <button className="admin-btn" onClick={async () => {
                if (!creditUser) return;
                const target = 999999;
                await client.patch(`/admin/users/${creditUser.id}/credits`, { amount: target - creditUser.credits });
                setUsers((prev) => prev.map((u) => (u.id === creditUser.id ? { ...u, credits: target } : u)));
                setCreditUser(null);
              }}>无限</button>
              <button className="admin-btn delete" onClick={async () => {
                if (!creditUser) return;
                await client.patch(`/admin/users/${creditUser.id}/credits`, { amount: -creditUser.credits });
                setUsers((prev) => prev.map((u) => (u.id === creditUser.id ? { ...u, credits: 0 } : u)));
                setCreditUser(null);
              }}>清零</button>
            </div>
            <div className="modal-actions">
              <button className="admin-btn edit" onClick={handleCreditSave}>确认调整</button>
              <button className="admin-btn" onClick={() => setCreditUser(null)}>取消</button>
            </div>
          </div>
        </div>
      )}

      {/* Edit API Key Modal */}
      {editingKey && (
        <div className="modal-overlay" onClick={() => setEditingKey(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>设置 {providerLabels[editingKey] || editingKey} API Key</h3>
            <div className="login-field">
              <label>API Key</label>
              <input
                type="password"
                value={keyValue}
                onChange={(e) => setKeyValue(e.target.value)}
                placeholder="请输入 API Key"
              />
            </div>
            <div className="modal-actions">
              <button className="admin-btn edit" onClick={() => handleSaveKey()}>保存</button>
              <button className="admin-btn" onClick={() => handleSaveKey('')}>清空</button>
              <button className="admin-btn" onClick={() => setEditingKey(null)}>取消</button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Rate Modal */}
      {editingRate && (
        <div className="modal-overlay" onClick={() => setEditingRate(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>设置 {providerLabels[editingRate] || editingRate} 费率</h3>
            <p className="credit-info">每 1000 字符消耗的积分数</p>
            <div className="login-field">
              <label>积分 / 1000 字符</label>
              <input
                type="number"
                value={rateValue}
                onChange={(e) => setRateValue(e.target.value)}
                min={1}
                max={999}
              />
            </div>
            <div className="modal-actions">
              <button className="admin-btn edit" onClick={handleSaveRate}>保存</button>
              <button className="admin-btn" onClick={() => setEditingRate(null)}>取消</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
