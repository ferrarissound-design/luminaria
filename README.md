# Luminaria ｜ 魔法と時計塔の王都

Three.js と WebGL 2 で王都の街路を散策する三人称視点のデモです。主人公以外の人物はいません。探索範囲は屋外の街区です。王城は遠景で、建物内部や城内には入れません。

## 起動

Node.js 22.12 以降を推奨します。

```sh
npm ci
npm run dev
```

配布用には `npm run build` を実行し、`dist/` 全体を HTTP(S) で配信します。手元での確認には `npm run preview` を使えます。

### 単体ファイル版

モデルを配置して `npm run offline` を実行すると、ビルド出力から `Luminaria.html` を作成します。モデル、スクリプト、WebP テクスチャは HTML 内に埋め込まれます。PC の WebGL 2 対応ブラウザで開いてください。スマートフォンのファイルプレビューなど、JavaScript の実行が許可されない環境では、代わりに配信サイトを開いてください。

## 操作

- タッチでは左スティックで移動、ドラッグで視点変更、右下のボタンで走行を切り替えます。
- PC では WASD または矢印で移動、Shift で走行、ドラッグで視点変更、ホイールで距離調整。M で地図、Esc で設定を開きます。
- 地図の地名を選ぶと移動します。スピーカーで環境音を切り替えます。

## 主人公

この作業環境と配布用 ZIP では、提供された `Aurelia_Game.zip` 内の `Aurelia.glb` をそのまま `public/Aurelia.glb` に置いています。モデルの身長は約 1.70 m で、正面は +Z、原点は両足の間です。52 本のボーンと内蔵パレットを使用します。

このモデルにはアニメーションクリップがありません。`src/aurelia.js` で足の位置から膝の曲げ角度を計算し、待機・歩行・走行を切り替えます。後ろ髪は Cascade と CascadeTip、衣装の裾は読み込み時に作る変形データで揺らします。これらの動きはゲーム内で生成され、元の GLB には保存されません。

公開リポジトリに誤って素材を配信しないよう、モデルは Git の追跡対象から外しています。ソースだけを取得した場合は `public/Aurelia.glb` を配置してからビルドしてください。ファイルがないときは予備モデルを表示します。配信時には閲覧者から GLB を取得できるため、公開前に素材の配布条件を確認してください。

設定画面で別の自己完結型 GLB を選ぶと、表示中のページだけで差し替わります。アップロードや永続保存は行いません。別のモデルでは骨格と動作の調整が必要になる場合があります。

## 描画

- 建築部品を InstancedMesh にまとめ、空間ごとの視錐台判定と距離別の細部の省略で負荷を抑えています。
- 石壁、舗装、屋根には KTX2、その他の画像には WebP を使用します。平面反射を低解像度で更新し、波紋と路面の法線で変形します。霧、光のにじみ、接地影は近似表現です。
- 画質の自動設定はフレームレートに応じて内部解像度を調整します。iPhone 17 実機での性能は未測定です。

## 素材とライセンス

以下の Poly Haven 素材（CC0）を変換・調整しています。

- [Castle Brick 01](https://polyhaven.com/a/castle_brick_01)
- [Cobblestone Floor 08](https://polyhaven.com/a/cobblestone_floor_08)
- [Roof Slates 02](https://polyhaven.com/a/roof_slates_02)
- [Plastered Wall 02](https://polyhaven.com/a/plastered_wall_02)
- [Wood Table Worn](https://polyhaven.com/a/wood_table_worn)
- [Mossy Stone Wall](https://polyhaven.com/a/mossy_stone_wall)
- [Evening Road 01 Pure Sky](https://polyhaven.com/a/evening_road_01_puresky)

文字盤、紋章、窓、予備の人物、都市はコードで生成しています。Aurelia は提供されたモデルで、上記の CC0 素材には含まれません。依存ライブラリのライセンスは `public/NOTICE.txt` を参照してください。
