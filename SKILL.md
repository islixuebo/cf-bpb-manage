---
name: cf-bpb-manage
description: Cloudflare Pages 面板管理 — 部署、健康检查(单个/批量)、配置查看、项目删除。凭证存储在 ~/.workbuddy/cf-config.json，不硬编码。当用户提到 "cf管理"、"部署面板"、"检查面板"、"删除项目"、"panel" 时触发。
---

# CF Panel Manager

## Overview
在 Cloudflare Pages 上管理代理面板的全生命周期。凭证存在 `~/.workbuddy/cf-config.json`，不写代码里。

> ❌ 禁止 `javascript-obfuscator`（触发 CF 8000119 封禁），用默认 mangle 模式

## Commands

| 命令 | 说明 |
|------|------|
| `config.js init` | 首次配置 CF Token + Account ID |
| `deploy.js` | 部署新项目（自动拉源码→混淆→KV→Pages→绑定） |
| `check.js <name>` | 单个项目健康检查 |
| `check.js --all` | 批量检查所有项目 |
| `list.js` | 列出 CF 所有资源 |
| `delete.js <name>` | 删除项目（双确认） |

## Workflow

```
首次:  config.js init → deploy.js → check.js <name>
日常:  check.js --all / list.js
清理:  list.js → delete.js <name>
```

部署时自动做：路由重命名(panel→admin等)、BPB→StatusHub替换、删除 obfuscator、强制 mangle、设 KV/env vars。

## Scripts

`scripts/` 下，全部通过 `node scripts/<file>` 运行。
