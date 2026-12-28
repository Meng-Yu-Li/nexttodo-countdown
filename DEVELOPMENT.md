# 倒计时 · 开发维护说明

这个文件给维护者看，不打进插件包。用户安装与设置见 [README.md](README.md)。

## 基本情况

- 类型：功能插件
- 当前版本：1.4.0
- 接口版本：api 1.3
- GitHub 仓库：https://github.com/Meng-Yu-Li/nexttodo-countdown
- 最新发布包：`..\_发布包\倒计时-1.4.0.zip`
- 插件简介：记录生日、纪念日、节日和考试，支持公历农历与当天提醒。

## 目录说明

- `plugin.json`：插件清单与扩展点。
- `index.html`、`panel.html`：主页面和面板页面；脚本、样式已内联。
- `icon.svg`、`screenshots/`：图标与市场截图。
- `README.md` / `README.en.md`：中英文用户说明。

## 构建与发布

仓库没有 `package.json`，使用官方 CLI：

```sh
npx @nexttodo/plugin@1.7.0 build
npx @nexttodo/plugin@1.7.0 check dist/plugin.zip --strict
```

更新 `plugin.json` 的 `version` 后提交，打 `vX.Y.Z` 标签推送，由 GitHub Actions 构建 Release；最终 zip 复制到 `_发布包/`。

## 注意事项

- 升级时保持已有倒计时数据的存储键和格式兼容。
- 农历算法、时区和提醒时间改动后需在手机与电脑各验证一遍。