# 枫雨在线 (FengYu ChatAI)

一个全栈 AI 对话助手，支持多 AI 模型、流式回复、Markdown 渲染、积分系统和管理后台。

## 功能特性

- **AI 对话** — 支持小米 MiMo、DeepSeek、阿里通义千问三种模型，可一键切换
- **流式输出** — 基于 SSE (Server-Sent Events) 的逐字流式回复
- **Markdown 渲染** — AI 回复支持 Markdown，含语法高亮代码块和复制按钮
- **历史对话** — 对话持久化存储，支持重命名和删除
- **积分系统** — 注册赠送 1000 积分，按字符数 × 模型费率扣减，无限积分用户显示"无限"
- **管理后台** — 用户管理、积分调整、API Key 配置（含开关）、模型费率设置
- **JWT 认证** — bcrypt 密码加密 + JWT Token 鉴权
- **响应式设计** — 桌面端侧边栏常驻，移动端滑出抽屉

## 截图预览

| | |
|:---:|:---:|
| **聊天首页** — AI 对话主界面，支持多轮对话 | **用户管理** — 管理员后台查看和管理用户 |
| ![聊天首页](Screenshot/1.png) | ![用户管理](Screenshot/2.png) |
| **API 配置** — 配置各 AI 服务商 API Key | **模型费率** — 设置各模型积分消耗费率 |
| ![API 配置](Screenshot/3.png) | ![模型费率](Screenshot/4.png) |
| **多模型支持** — 一键切换 AI 模型 | **代码编写** — AI 生成代码，语法高亮显示 |
| ![多模型支持](Screenshot/5.png) | ![代码编写](Screenshot/6.png) |

## 技术栈

| 前端 | 后端 |
|------|------|
| React 19 + TypeScript | Node.js + Express |
| Vite 8 | better-sqlite3 |
| react-router-dom v7 | JWT (jsonwebtoken + bcryptjs) |
| react-markdown + highlight.js | Server-Sent Events (SSE) |
| Axios | OpenAI-compatible API |

## 项目结构

```
├── frontend/             # React 前端 (端口 5101)
│   └── src/
│       ├── api/           # Axios 客户端 (JWT 拦截器)
│       ├── components/
│       │   ├── Chat/      # ChatArea, MessageBubble, WelcomeScreen
│       │   └── Sidebar/   # 侧边栏 + 用户菜单
│       ├── contexts/      # AuthContext (登录态管理)
│       └── pages/         # ChatPage, AdminPage, LoginPage
└── backend/              # Express 后端 (端口 5102)
    └── src/
        ├── middleware/    # JWT 认证中间件
        ├── routes/        # auth, chat, conversations, admin
        ├── services/      # AI 服务商抽象层 + SSE 流式
        └── utils/         # 数据库种子脚本
```

## 快速开始

### 环境要求

- Node.js >= 18
- npm >= 9

### 安装依赖

```bash
# 后端
cd backend
npm install

# 前端
cd ../frontend
npm install
```

### 启动项目

```bash
# 终端 1 — 启动后端 (http://localhost:5102)
cd backend
npm run dev

# 终端 2 — 启动前端 (http://localhost:5101)
cd frontend
npm run dev
```

首次启动后端会自动创建 SQLite 数据库并写入种子数据。

### 默认管理员账号

| 用户名 | 密码 |
|--------|------|
| `admin` | `123456` |

管理员登录后可在管理后台配置 AI 服务商的 API Key。

## 配置 AI 模型

使用管理员账号登录，进入**管理后台 → API Key 配置**，填写各服务商的 API Key 并开启开关：

| 服务商 | 模型 | API 地址 | 获取 Key |
|--------|------|----------|----------|
| MiMo (小米) | mimo-v2-flash | api.xiaomimimo.com | 小米开放平台 |
| DeepSeek | deepseek-chat | api.deepseek.com | DeepSeek 控制台 |
| Qwen (通义千问) | qwen-plus | dashscope.aliyuncs.com | 阿里云百炼 |

在**模型费率**标签页可调整每个模型每千字符消耗的积分数（默认 10）。

## 积分规则

- 新用户注册赠送 **1000** 积分
- 发送对话时扣除积分，公式：`max(1, round((总字符数 / 1000) × 费率))`
- 总字符数 = 用户消息长度 + AI 回复长度
- 积分 ≥ 999999 显示"无限"，不扣除
- 管理员可手动调整任意用户的积分
- 无可用 AI 模型时无法发送消息，不会扣分

## API 接口

### 认证 (`/api`)

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/auth/register` | 注册 `{ username, password }` |
| POST | `/auth/login` | 登录 `{ username, password }` |
| GET | `/auth/me` | 获取当前用户信息 |

### 对话 (`/api/conversations`)

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/conversations` | 获取对话列表 |
| POST | `/conversations` | 创建新对话 |
| GET | `/conversations/:id/messages` | 获取对话消息 |
| PATCH | `/conversations/:id` | 重命名对话 |
| DELETE | `/conversations/:id` | 删除对话 |

### 聊天 (`/api/chat`)

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/chat/models` | 获取可用模型列表 |
| POST | `/chat/:conversationId/stream` | 流式发送消息 (SSE) |
| GET | `/chat/credits-stats` | 获取积分统计 |

### 管理 (`/api/admin`) — 需管理员权限

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/admin/users` | 用户列表 |
| PATCH | `/admin/users/:id` | 编辑用户 |
| DELETE | `/admin/users/:id` | 删除用户 |
| PATCH | `/admin/users/:id/credits` | 调整积分 |
| GET | `/admin/api-keys` | API Key 列表 |
| PUT | `/admin/api-keys/:provider` | 设置 API Key |
| PATCH | `/admin/api-keys/:provider` | 开关 API Key |
| GET | `/admin/model-rates` | 费率列表 |
| PUT | `/admin/model-rates/:provider` | 设置费率 |

## 环境变量

后端 `backend/.env`：

```env
JWT_SECRET=fengyu-chat-secret-key-2026
PORT=5102
```

## 宝塔面板部署指南

以下教程面向零基础用户，将项目完整部署到云服务器。全程使用宝塔面板操作，不需要手写命令。

---

### 第一步：购买云服务器并安装宝塔面板

如果你已经有服务器和宝塔面板，请跳过这一步直接看第二步。

**1.1 购买云服务器**

推荐阿里云、腾讯云、华为云等国内云厂商，最低配置 2核2G 即可。操作系统选择 **CentOS 7.x / Ubuntu 20.04 / 22.04**。

**1.2 安装宝塔面板**

购买服务器后，登录云厂商的控制台找到"远程连接"（也叫 VNC 或 Workbench），会打开一个黑窗口（命令行）。依次执行以下命令安装宝塔（复制粘贴即可）：

```bash
# CentOS 系统执行这个
yum install -y wget && wget -O install.sh https://download.bt.cn/install/install_lts.sh && bash install.sh
```

```bash
# Ubuntu 系统执行这个（两个选一个就行）
wget -O install.sh https://download.bt.cn/install/install-ubuntu_6.0.sh && bash install.sh
```

安装完成后，命令行会显示宝塔面板的**登录地址**、**用户名**和**密码**，请复制保存好。然后在浏览器中打开面板地址并登录。

---

### 第二步：安装所需软件

登录宝塔面板后，按以下步骤安装 Node.js 和 Nginx。

**2.1 打开软件商店**

宝塔左侧菜单栏 → **软件商店**。

**2.2 安装 Node.js 版本管理器**

在软件商店的搜索框中输入 `node`，找到 **Node.js版本管理器**，点击右侧的**安装**按钮。版本选择 **v20.x**（或最新 LTS 版本），等待安装完成。

> 安装完成后，点击 Node.js版本管理器右侧的**设置**，在弹出的窗口中点击**版本切换**，选择一个版本（如 v20.x），点击**切换**。这步很重要，否则系统无法识别 node 命令。

**2.3 安装 PM2 管理器**

回到软件商店，搜索 `pm2`，找到 **PM2管理器**，点击**安装**。安装完成后无需额外配置。

**2.4 安装 Nginx**

在软件商店中搜索 `nginx`，找到 **Nginx**，点击**安装**。安装完成后左侧菜单会出现"网站"选项。

---

### 第三步：准备项目文件

**3.1 在本机压缩项目**

在你电脑的项目文件夹上右键 → 压缩为 ZIP 文件（文件名任意，如 `fengyu.zip`）。

**3.2 上传到服务器**

1. 宝塔左侧菜单栏 → **文件**
2. 进入目录 `/www/wwwroot/`
3. 点击顶部工具栏的**上传**按钮
4. 选择你刚压缩的 `fengyu.zip`
5. 上传完成后，找到该文件，右键 → **解压**
6. 解压后会得到一个文件夹，将其**重命名**为 `fengyu`（或者在解压时就指定这个名字）

最终服务器上的文件路径应该是这样的：

```
/www/wwwroot/fengyu/
├── backend/       # 后端代码
├── frontend/      # 前端代码
├── Screenshot/    # 截图（可忽略）
└── README.md
```

> 如果解压后多了一层目录（例如 `/www/wwwroot/fengyu/fengyu/`），说明套了一层文件夹，请把内层文件移动到外层。

---

### 第四步：安装后端依赖

**4.1 打开终端**

宝塔左侧菜单栏 → **终端**（如果没有终端功能，在软件商店搜索安装"宝塔终端"）。

**4.2 进入后端目录**

在终端中逐条执行以下命令（每条输入后按回车）：

```bash
cd /www/wwwroot/fengyu/backend
```

**4.3 安装依赖**

继续在终端执行：

```bash
npm install
```

> 这一步会下载项目所需的所有依赖包，耗时约 30 秒到 2 分钟，等待出现 `found 0 vulnerabilities` 即为成功。

---

### 第五步：配置环境变量

**5.1 找到 .env 文件**

在宝塔左侧菜单 → **文件** → 进入 `/www/wwwroot/fengyu/backend/`，找到 `.env` 文件，右键 → **编辑**。

**5.2 修改 JWT_SECRET**

把 `JWT_SECRET` 的值改成一段只有你知道的随机字符串，越乱越好。例如：

```env
JWT_SECRET=8f3a1b2c9d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f
```

> 可以使用这个在线工具生成随机字符串：打开 https://tool.chinaz.com/tools/randstr 生成 40 位以上的随机字符。
> 
> **安全警告**：不要使用默认值 `fengyu-chat-secret-key-2026`，否则别人可以伪造登录。

**5.3 确认端口**

确保 `.env` 文件中有这一行：

```env
PORT=5102
```

修改完成后点击编辑器右上角的**保存**按钮。

---

### 第六步：创建网站（Nginx 配置）

**6.1 添加站点**

1. 宝塔左侧菜单栏 → **网站**
2. 点击左上角的 **添加站点**
3. 在弹出的窗口中填写：
   - **域名**：输入你的域名（例如 `chat.yourdomain.com`），如果没有域名，可以先填服务器的公网 IP 地址
   - **根目录**：点击输入框右侧的文件夹图标，选择 `/www/wwwroot/fengyu/frontend/dist`（先选到 `frontend` 然后手动加上 `/dist`）
   - **FTP**：不创建
   - **数据库**：不创建
   - **PHP版本**：选择"纯静态"
4. 点击**提交**

**6.2 修改 Nginx 配置**

1. 在网站列表中，点击刚创建站点右侧的 **设置**
2. 在弹出的窗口中选择左侧的 **配置文件**
3. 将编辑框中的**全部内容**替换为以下代码：

```nginx
server {
    listen 80;
    server_name 你的域名.com;   # ← 改成你的域名（如果没有域名填服务器IP）

    # 前端静态文件目录
    root /www/wwwroot/fengyu/frontend/dist;
    index index.html;

    # ↓↓↓ 接口转发（将前端请求转发到后端 5102 端口）↓↓↓
    location /api/ {
        proxy_pass http://127.0.0.1:5102;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # 以下三行很重要：让 AI 回复可以逐字输出，不会卡住
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 300s;
    }

    # ↓↓↓ SPA 路由支持（解决刷新页面变 404 的问题）↓↓↓
    location / {
        try_files $uri $uri/ /index.html;
    }

    # ↓↓↓ 静态资源缓存（加快图片、CSS、JS 的加载速度）↓↓↓
    location /assets/ {
        expires 30d;
        add_header Cache-Control "public, immutable";
    }
}
```

4. 将 `server_name` 后的 `你的域名.com` 改成你的实际域名（如果没有域名，填服务器 IP）
5. 点击**保存**

---

### 第七步：修改前端 API 地址

前端代码里写死了后端地址为 `localhost:5102`，在服务器上需要改为你的域名。

**7.1 修改 client.ts**

宝塔左侧菜单 → **文件** → 进入 `/www/wwwroot/fengyu/frontend/src/api/`，找到 `client.ts`，右键编辑。找到以下内容：

```typescript
const client = axios.create({
  baseURL: 'http://localhost:5102/api',   // ← 把这一行改成你的域名
});
```

改为：

```typescript
const client = axios.create({
  baseURL: 'https://你的域名.com/api',   // 有 HTTPS 就用 https://
});
```

保存文件。

**7.2 修改 ChatPage.tsx**

进入 `/www/wwwroot/fengyu/frontend/src/pages/`，找到 `ChatPage.tsx`，右键编辑。找到以下内容（在文件靠前的位置）：

```typescript
const API_BASE = 'http://localhost:5102/api';   // ← 改这一行
```

改为：

```typescript
const API_BASE = 'https://你的域名.com/api';   // 和上面一致
```

保存文件。

> 如果没有域名、只想用 IP 访问，则改为 `http://你的服务器IP:5102/api`。但 IP 方式无法配置 HTTPS，建议使用域名。

---

### 第八步：构建前端

**8.1 安装前端依赖**

在宝塔终端中执行：

```bash
cd /www/wwwroot/fengyu/frontend
npm install
```

**8.2 构建前端**

继续在终端执行：

```bash
npm run build
```

> 这一步会把前端代码打包成静态文件（HTML/CSS/JS），输出到 `dist/` 目录。等待出现 `✓ built in Xs` 即为成功。

---

### 第九步：启动后端

**9.1 使用 PM2 启动**

在宝塔终端中执行：

```bash
cd /www/wwwroot/fengyu/backend
pm2 start src/index.js --name fengyu-server
```

> 这一句的意思是：用 PM2 守护运行后端程序，并取名为 `fengyu-server`。

**9.2 查看是否启动成功**

执行：

```bash
pm2 list
```

如果看到一个表格中 `fengyu-server` 的 `status` 列为 `online`，说明启动成功。

**9.3 设置开机自启**

```bash
pm2 save
pm2 startup
```

> 设置后即使服务器重启，后端也会自动运行。

**9.4 验证后端**

在浏览器中访问 `http://你的域名.com/api/auth/me`（或 `http://你的IP/api/auth/me`），如果看到返回 `{"error":"未提供认证令牌"}` 或类似的 JSON 信息，说明前后端已联通。

---

### 第十步：配置 HTTPS（免费证书）

> 强烈建议配置 HTTPS，否则部分浏览器会拦截请求，且数据在传输中是明文。

1. 宝塔左侧菜单 → **网站**
2. 在站点列表中找到你的站点，点击右侧的 **设置**
3. 选择左侧的 **SSL**
4. 选择 **Let's Encrypt** 标签页
5. 勾选你的域名，点击 **申请**
6. 申请成功后，打开 **强制 HTTPS** 开关

> 注意：申请 Let's Encrypt 证书要求你的域名已正确解析到服务器 IP，且 80 端口已放行。

配置 HTTPS 后，如果之前修改了 Nginx 配置文件，需要同步更新 `proxy_set_header X-Forwarded-Proto https;`。宝塔面板一般会自动处理。

---

### 第十一步：完成并测试

1. 在浏览器中输入你的域名（或 IP），回车
2. 你应该能看到项目的登录页面
3. 使用默认管理员账号登录：用户名 `admin`，密码 `123456`

**首次登录后请务必做以下操作：**

1. **修改管理员密码**：进入管理后台 → 用户管理 → 找到 admin 账号 → 编辑 → 设置新密码
2. **配置 API Key**：进入管理后台 → API Key 配置 → 填写各 AI 服务商的 Key → 开启开关
3. **设置模型费率**：进入管理后台 → 模型费率 → 设置每千字符消耗积分

---

### 日常维护

#### 更新代码

后续代码有修改时，按以下步骤更新：

1. **上传新代码**：在宝塔文件管理中将新文件覆盖到对应目录
2. **更新后端**：

```bash
cd /www/wwwroot/fengyu/backend
npm install            # 如果依赖有变化
pm2 restart fengyu-server
```

3. **更新前端**：

```bash
cd /www/wwwroot/fengyu/frontend
npm install            # 如果依赖有变化
npm run build          # 重新打包
```

> 前端更新后只需刷新浏览器就能看到效果，Nginx 无需重启。数据库文件 `backend/data.db` 包含所有用户数据，**不要覆盖它**。

#### 数据库备份

建议定期备份数据库，防止意外丢失数据：

1. 宝塔左侧菜单 → **计划任务**
2. 点击**添加任务**
3. 任务类型选择 **Shell脚本**
4. 执行周期选择 **每天**，时间选凌晨（如 03:00）
5. 脚本内容填入：

```bash
cp /www/wwwroot/fengyu/backend/data.db /www/backup/fengyu-$(date +%Y%m%d).db
```

6. 点击**确定**

这样每天凌晨会自动备份数据库，备份文件在 `/www/backup/` 目录中，文件名带有日期（如 `fengyu-20260528.db`）。

#### 查看后端日志

如果遇到问题需要排查，可以查看后端实时日志：

```bash
pm2 logs fengyu-server
```

按 `Ctrl + C` 退出日志查看。

#### 重启后端

```bash
pm2 restart fengyu-server
```

---

### 常见问题

**Q: 打开网站一片空白或显示 404？**  
A: 检查前端是否已经构建（`npm run build`），以及 Nginx 配置中的 `root` 路径是否正确指向 `frontend/dist`。

**Q: 发送消息报"网络错误"？**  
A: 检查两处 API 地址（`client.ts` 和 `ChatPage.tsx`）是否已改为你的域名。同时确认后端已启动（`pm2 list` 查看状态）。

**Q: AI 回复不是逐字输出，等很久才一次性显示？**  
A: 检查 Nginx 配置中是否有 `proxy_buffering off;` 这一行。修改配置后记得在网站设置中重载 Nginx。

**Q: 刷新页面（如 /admin）出现 404？**  
A: Nginx 配置中缺少 `try_files $uri $uri/ /index.html;`，检查并保存配置后重载 Nginx。

**Q: 登录后报 401 或 token 无效？**  
A: 服务器时间不准可能导致 JWT 验证失败。在宝塔终端执行 `date` 检查时间，如果不对可以执行 `ntpdate -u ntp.aliyun.com` 同步时间。

**Q: SQLite 数据库报错"no such table"？**  
A: 删除 `backend/data.db` 文件，然后重启后端，系统会自动重建数据库并写入初始数据。注意这会丢失已有用户数据。

**Q: PM2 启动后端提示端口被占用？**  
A: 执行 `lsof -i:5102` 查看谁占用了端口，然后执行 `pm2 stop fengyu-server` 后再重新启动。如果之前启动过旧版后端，可能进程未退出。

**Q: 找不到 npm / node 命令？**  
A: 回到第二步，确认 Node.js 版本管理器已安装并且已**切换版本**（在设置中点击版本切换，选择 v20.x）。切换后重新打开终端窗口。如果还不行，在终端执行 `source ~/.bashrc`。

## 浏览器支持

所有现代浏览器（Chrome、Firefox、Safari、Edge）。移动端适配至 375px 宽度。
