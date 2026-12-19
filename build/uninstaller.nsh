; Elec Inventory 自定义卸载确认
; 由 electron-builder 打包进 NSIS 卸载程序（Uninstall Elec Inventory.exe）：
; 控制面板、开始菜单与安装目录中的卸载入口调用的是同一个 exe。
;
; 行为：
;   1. 双击卸载程序后立即弹窗，声明会删除程序与全部本地数据；
;   2. 选择"否"直接退出，程序与数据都不删除；
;   3. 选择"是"继续进入标准卸载流程，数据目录由 deleteAppDataOnUninstall 清空；
;   4. 静默卸载（/S）跳过确认，直接清理（供脚本/自动化使用）。

!macro customUnInit
  IfSilent elec_uninit_skip

  MessageBox MB_YESNO|MB_ICONEXCLAMATION \
    "卸载 Elec Inventory 将删除程序，并清空本机保存的全部数据：$\r$\n\
    $\r$\n\
    - 库存条目与数量$\r$\n\
    - 价格历史与库存流水$\r$\n\
    - 主题、语言等所有设置$\r$\n\
    $\r$\n\
    删除后无法恢复。确定要卸载吗？" \
    IDYES elec_uninit_continue

  ; 用户取消：直接退出卸载程序
  Quit

  elec_uninit_continue:
  elec_uninit_skip:
!macroend
