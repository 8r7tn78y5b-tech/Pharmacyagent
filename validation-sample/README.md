# 软件验收样例

本目录文件仅用于验证软件能否正确解析和保存数据，**不是 DrugCLIP、HADDOCK、GROMACS 或 ADMETlab 的真实科研结果**。

推荐先运行自动验收：

```bash
node tests/run-offline-tests.mjs
```

如需在界面里手工验证当前主流程，可按下面步骤使用样例文件：

1. 启动网站并用 `site/data/bootstrap-admin.txt` 中的管理员凭据登录。
2. 新建 `P00533` 项目，选择并确认一个实验结构。
3. 在 DrugCLIP 初筛中记录任务，上传 `selected_ligands.csv`；解析结果应为 2 条有效、1 条待核查，勾选 `TEST-CMP-001`。
4. 为 `TEST-CMP-001` 建立 HADDOCK 任务，上传本目录的 `haddock_results.zip`；解析后最佳 HADDOCK score 应为 `-91.2`。
5. 将该候选人工确认为苗头。
6. 为苗头建立 GROMACS 任务，上传 `gromacs_results.zip`；应识别 GROMACS `2024.3` 以及 RMSD/RMSF/回旋半径曲线。
7. 建立 ADMETlab 任务，上传 `admetlab3_results.csv`；应匹配 `TEST-CMP-001` 并标记 `UNKNOWN-TEST` 为未匹配。
8. 打开研究报告，检查上述真实上传记录、文件哈希与解析摘要。

样例 ZIP 是从验收脚本中的合成样本生成的，只证明流程、解析器和数据库写入可用。接入真实科研数据前，应使用真实工具导出文件核对表头字段。
