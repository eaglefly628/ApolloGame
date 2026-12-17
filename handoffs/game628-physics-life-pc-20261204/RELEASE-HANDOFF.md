# 发布席内部 U 盘交接

本轮仅迁机开发，不发布游戏。当前 Git 交付的权威入口为本目录 README；远端源码基线与旧候选在里面逐项区分。

## 最小运行包

本席共享仓库交接目录 `handoffs/game628-physics-life-pc-20261204/` 中有实际文件 `Game628-Physics-Life-Runtime-20261204.zip`。大小 34,761,794 字节，SHA-256 `51826af40ecdf75fb96cf0735aeba7d0359d8863df5201f8cf31ffbdfe5b84fd`；99 个目标路径、98 个唯一内容对象。ZIP 不进入 Git，交发布席复制到 U 盘。

`runtime-assets.json` 逐项记录相对目的路径、字节、SHA-256、用途、来源及内部复制范围。包中的对象按散列去重；只能用同版本 `restore-assets.py` 恢复，不能把 objects 目录当网页根目录。实际制作者电脑的源文件定位另存在本席本地 `LOCAL-SOURCES.json`，不上传个人绝对路径。

包包含生活街区/面包房的冻结场景和运行模型、捕虫花园最终运行网格及继承角色/网、K 节庆五件成品和小屋背景道具，以及棋坛的原生 SVG 与已登记 CC0 麻将牌面。K 道具是内部交付的原创项目资产；花园和角色保留既有项目内部范围，不推定对外新许可。麻将牌面来自 FluffyStuff/riichi-mahjong-tiles（CC0-1.0）；本轮不把其原始第三方图像上传 GitHub，原来源/许可已在棋坛 `art-manifest.json` 登记。

## 可编辑美术与原始来源

`editing-inputs.json` 列出花园最终 packed blend、导出 blend、生成器与来源链的相对路径、字节、散列、用途及范围。本席本地 `EDITING-LOCAL-SOURCES.json` 提供对应真实文件位置，供发布席按需取件；运行 ZIP 不含这一组编辑输入。打包 blend 便于内部继续编辑，但重新跑生成器仍需来源链中的 K/My Home 原件。

节庆 K 原始母件由道具席保存，交接索引相对其工作根为 `festival-target-v1-20261202/G628-FESTIVAL-TARGET-V1.json`。五件最终 GLB 已在本轮运行包中逐字节保存，grip/emit/tip/target-center 接点保留；修改建模需要向 K 取对应母件，不把运行 GLB 冒称完整建模源。

布料重放的宿主/角色/Jolt 闭包与钓鱼的实际池塘数据仍按 [PR #12](https://github.com/eaglefly628/ApolloGame/pull/12) 的 `MISSING-INPUTS.json` 向原归属席取得。本轮没有用别的水面代替指定池塘，也没有上传许可不明的动作候选。

## 保留但本轮不重复上传的候选

原 `game628-bugcatch-20261201`、`game628-bug-rework-20261201` 的源码/网页归档保留在本席原交接目录。它们是历史迭代，最新 garden 已包含当前玩法与自带生活底座。本轮不传旧试玩、证据视频、浏览器 profile、缓存或 node_modules。

统一镇/NPC runtime、正式街区路径、小屋已签版和各席大美术包由各归属席交付，本轮不移动或覆盖其工作树。Windows 真机运行、美术总监签收、正式统一存档迁移未在本轮完成。

## 花园引擎依赖

同目录实际制品 `Game628-Life-Engine-Dependency-20261204.bundle`，15,702 字节，SHA-256 `a36677d249326ffe7d50da54b29c96f99e7b6a0a877925d2b531fb714fd21101`。源自引擎席已经提交的 `5ff9a3b74`、`3fbe00fe6`、`daa00abb2`，不是本席改写，未冒领或上传到本席 GitHub。以 `40768c08…` 为先决提交，可用 `git bundle verify` 验证。`prepare-garden.py` 在新工作树恢复这份引擎依赖，再复制本席白名单；当前远端基线直接运行花园会缺 strictRead，必须执行这一步。
