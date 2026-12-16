# Luminaria ｜ 魔法と時計塔の王都

Three.js と WebGL 2 で王都の街路を散策する三人称視点のデモです。主人公以外の人物はいません。探索範囲は屋外の街区です。王城は遠景で、建物内部や城内には入れません。

## 起動

Node.js 22.12 以降を推奨します。

```sh
npm ci
npm run dev
```

配布用には `npm run build` を実行し、`dist/` 全体を HTTP(S) で配信します。手元での確認には `npm run preview` を使えます。

## 操作

- タッチでは左スティックで移動、ドラッグで視点変更、右下のボタンで走行を切り替えます。
- PC では WASD または矢印で移動、Shift で走行、ドラッグで視点変更、ホイールで距離調整。M で地図、Esc で設定を開きます。
- 地図の地名を選ぶと移動します。スピーカーで環境音を切り替えます。

## 主人公

Aurelia.glb は同梱していません。既定では手続き的に生成した仮モデルを表示します。設定画面から自己完結した GLB を選択すると、現在のページ内で差し替えます。サーバーへのアップロードや永続保存は行いません。

常時使用する場合は、利用と配布の許諾を確認したうえで `public/Aurelia.glb` に置き、再ビルドしてください。配信すると閲覧者もモデルをダウンロードできます。+Y が上、+Z が正面を想定し、全高を約 1.77 m に調整します。Idle、Walk、Run などに対応する名前のクリップ、または一般的な英語の骨名を参照します。独自のリグやルート移動を含むクリップには個別調整が必要です。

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

文字盤、紋章、窓、人物、都市はコードで生成しています。依存ライブラリのライセンスは `public/NOTICE.txt` を参照してください。
