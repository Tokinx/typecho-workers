# Intelligence

AI 智能助手：写作辅助、自动摘要、搜索方式。

设置页：`/admin/plugin/intelligence`（插件列表「设置」入口）。

## 功能

- **写作辅助**：文章/页面编辑器内生成、润色、纠错、继续调整（OpenAI 兼容 LLM）
- **智能摘要**：可开启发布时自动生成 AI 内容概览；长度可选短 / 中 / 长（约 80 / 120 / 200 字）；关闭后停止自动生成，前台隐藏已有摘要，重新开启后恢复显示
- **手动批量生成**：设置页串行为已发布文章/页面生成 AI 摘要，不受智能摘要开关影响（单篇最多尝试 3 次）
- **搜索方式**：默认站内搜索（标题 + 正文）/ Bing / Google

## 配置

存于 `typecho_options`：`plugin:typecho-plugin-intelligence`

| 字段 | 说明 |
|------|------|
| `endpoint` / `apiKey` / `model` / `temperature` / `maxTokens` | LLM 基础设置 |
| `autoSummary` | `"0"` / `"1"` |
| `summaryLength` | `short`（80）\| `medium`（120，默认）\| `long`（200） |
| `searchProvider` | `default` \| `bing` \| `google` |

摘要写入 `typecho_fields`，`name = intelligence_summary`。

### 自动生成的时机与边界

- `autoSummary = "1"` 且接口地址、API Key、模型均已填写时，`post:finishPublish` / `page:finishPublish` 自动生成摘要，包括新发布及更新已发布的文章、页面。每次触发都会调用 AI；默认关闭。开关可在未配齐 AI 时保存，但不会实际调用。
- 草稿、待审核、私密或隐藏内容不生成摘要。关闭智能摘要后，发布流程和主题均跳过摘要读写，已有摘要保持不变。
- 生产请求通过 `waitUntil` 在后台生成，不阻塞正常发布；没有执行上下文时等待任务完成，避免丢失写入。
- AI 失败或返回空白时保留已有摘要，不拿正文截断顶替。自动失败记录日志，不阻止文章/页面保存。
- 摘要长度由 `summaryLength` 控制；prompt 与 `max_tokens` 会按目标字数收紧，不在服务端二次截断模型输出。
- 手动批量操作使用已保存的 AI 配置，可跳过已有摘要；取消勾选会重新生成并覆盖，包括历史截断摘要。不自动删除历史数据。
- 摘要不会写入正文，也不用于外部搜索。Warm 和 Mist 主题在插件启用且智能摘要开启时显示已有文章摘要，展示无需配置 AI 接口。


## 搜索行为

- 默认使用现有标题 + 正文 LIKE 查询，不维护 FTS 表或内存搜索索引。
- Bing / Google 模式下，前台表单由浏览器直接跳转到固定搜索引擎地址，查询为 `关键词 site:正式站点域名`；提交不经过本站重定向。
- 域名取自保存的 `siteUrl`，不使用当前请求或预览地址；外部结果取决于收录情况，不保证实时或完整。
- 外部模式通过 `route:request` 在标准配置/插件初始化后、分页改写与页面渲染前，对 `/search`、`/search/*`、首页 `?s=` 与首页表单 POST `s` 返回轻量 404（no-store）。配置/启动检查仍可能产生数据库读取，不承诺爬虫请求零读取。
- 保存设置沿用 `setOption` 的配置及公共页面缓存失效链路；跨实例遵循既有缓存传播时效。
- 插件停用或未知配置值时恢复默认站内搜索。旧 `searchScope` 被忽略，不会自动启用外部搜索；下次保存写入 `searchProvider`。
- 保存设置不强制填写 AI 接口/密钥；未配齐时 AI 写作与自动摘要不生效，不阻塞搜索等其它项保存。开启智能摘要且 AI 配置完整时才会在发布时生成。
- 使用 `archive:footer` 注入脚本，自动识别原有 `name="s"` 且 action 指向本站首页或 `/search/*` 的表单；无需修改主题或添加 Intelligence 专属属性。使用 Base 或标准前台 hook 的主题均可接入；绕过前台 hook 的第三方主题需自行调用标准 hook。
- 外部直跳需要 JavaScript；禁用时由插件 footer 显示搜索引擎链接和手动搜索提示。
- 脚本支持 InstantClick：每次提交读取当前页面配置，页面不含插件标记时保持原生提交；重复执行不累积监听器。默认模式不注入脚本。
- provider 配置解析、浏览器跳转、请求判断与 404 响应全部位于插件内的 `search.ts`；核心不读取 Intelligence 配置。
- 已部署过实验 FTS 的数据库不自动删表；遗留 `typecho_engine_fts` 不再读写。如需回收空间，应备份后另行清理，不修改 Drizzle 迁移。

## 开发

```bash
bun run test src/plugins/typecho-plugin-intelligence/
```
