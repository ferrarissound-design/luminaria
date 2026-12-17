# Luminaria ｜ 魔法と時計塔の王都

[Safariでプレイする](https://ferrarissound-design.github.io/luminaria/)

Three.js と WebGL 2 を使った三人称視点の3Dアクションゲームです。Vesper を操作して王都を駆け、魔法の封印を解きます。主人公以外の人物はいません。探索範囲は屋外の街区です。王城は遠景で、建物内部や城内には入れません。

![夕暮れの時計塔広場と Vesper](public/compat/vesper-city.jpg)

## 起動

Node.js 22.12 以降を推奨します。

```sh
npm ci
npm run dev
```

配布用には `npm run build` を実行し、`dist/` 全体を HTTP(S) で配信します。手元での確認には `npm run preview` を使えます。

### GitHub Pages

`main` のルートが配信元です。編集対象は `game/index.html`、`src/`、`public/` です。更新時は `npm run pages` でルートの `index.html` と `pages-assets/` を生成し、ソースの変更と一緒にコミットしてください。Vesper とテクスチャは `public/` から配信します。

iPhone では Safari の共有メニューから「ホーム画面に追加」を選ぶと、アイコンから直接起動できます。

### 単体ファイル版

`npm run offline` を実行すると、ビルド出力から `Luminaria.html` を作成します。モデル、スクリプト、WebP テクスチャは HTML 内に埋め込まれます。PC の WebGL 2 対応ブラウザで開いてください。スマートフォンのファイルプレビューなど、JavaScript の実行が許可されない環境では、代わりに配信サイトを開いてください。

## 星鐘の試練

広場正面に浮かぶ金の封印に近づいて斬ると、タイムアタックが始まります。次の目標の方向と距離は左上に表示されます。跳躍、回避、３連斬り、二段ジャンプ、空中ダッシュ、門での回避の順に進み、最後に赤い印の上で跳んで急降下攻撃を決めましょう。自己ベストはブラウザのローカルストレージに保存されます。

左上の「星鐘の試練」で一時停止し、再挑戦や自由探索に切り替えられます。自由探索でもすべての技を使えます。地図の地名を選んで移動すると、進行中の試練はリセットされます。

## 操作

| 操作 | タッチ | PC |
| --- | --- | --- |
| 移動・走行 | 左スティック・「走る」で切替 | WASD または矢印・Shift |
| 視点 | ドラッグ | ドラッグ・ホイールで距離調整 |
| 跳躍 | 跳躍 | Space |
| 斬撃 | 斬撃 | J または左クリック |
| 回避 | 回避 | K または右クリック |
| 試練・地図・設定 | 左上の試練・右上の地図と歯車 | T・M・Esc |

空中ではもう一度跳べます。空中で回避を押すと一度だけダッシュ、斬撃を押すと急降下攻撃になります。地上では斬撃を連打または長押しすると３連斬りが出ます。スピーカーで環境音と効果音を切り替えます。

## 主人公

ゲームで使用するモデルは [public/Vesper_Slim.glb](public/Vesper_Slim.glb) に同梱しています。モデルの身長はポニーテールを含めて約 1.71 m で、正面は +Z、原点は両足の間です。56 本のボーンと内蔵パレットを使用します。

このモデルにはアニメーションクリップがありません。`src/vesper.js` で足の位置から膝の曲げ角度を計算し、待機・歩行・走行に加えて跳躍、回避、斬撃の姿勢を作ります。ポニーテールには Tail01〜03、マントには Mantle01〜02、腰の飾りには Relic を使います。裾はゲームの起動時に作る変形データで揺らします。これらの動きはゲーム内で生成され、元の GLB には保存されません。

骨格と歩行時の接地、アクション、試練の進行は `npm test` で確認できます。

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

文字盤、紋章、窓、都市はコードで生成しています。Vesper は提供されたモデルで、上記の CC0 素材には含まれません。依存ライブラリのライセンスは `public/NOTICE.txt` を参照してください。
