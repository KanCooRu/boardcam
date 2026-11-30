# 성운의 모루 · Higgsfield 웹 에셋 프롬프트 (v2 · 스타일 추천 포함)

이 문서는 사용자님이 **higgsfield.ai 웹(무제한 모델)** 에서 직접 그림을 뽑기 위한 프롬프트 모음입니다.
뽑은 그림을 test1에 올려 주시면 Claude가 배경 제거·애니메이션(AutoSprite)·게임 적용을 합니다.

---

## 0. 추천 스타일 — "성운 대장간 하이 판타지"

### 결론
**고급 애니메이션풍 하이 판타지(7등신)** + 우리 게임만의 **"별의 금속을 모루에서 두드린다"** 모티프.
셀 애니메이션의 깔끔한 선·면 위에, 대장간 불빛과 성운 빛을 그림처럼 칠하는 방식입니다.

### 왜 이 스타일인가 (판타지 방치형 RPG 기준)
- **방치형의 매출은 스킨에서 나옵니다.** 플레이어가 "갖고 싶다"고 느끼려면 캐릭터가 멋있고 매력적이어야 해서, 귀여운 SD보다 7등신 애니풍이 유리합니다.
- **등급 연출이 크게 보입니다.** 7등신은 몸이 길어 날개·후광·망토·빛 리본을 넓게 펼칠 수 있어 천상·한정 스킨의 차이가 확실히 보입니다.
- **지금 전투 화면 구조와 맞습니다.** 현재 캐릭터 배치·움직임 틀이 7등신 기준이라, 그림만 바꿔도 적용이 빠릅니다.
- **작은 폰 화면 문제**는 직업별 실루엣·대표색·림라이트(윤곽 빛)로 해결합니다.

### 다른 선택지와 비교
| 스타일 | 장점 | 단점 | 판단 |
|---|---|---|---|
| **애니풍 하이 판타지 7등신 (추천)** | 스킨 판매력, 화려한 등급 연출, 지금 구조와 호환 | 그림 품질 기준이 높음 | 추천 |
| SD 2.5~3등신 귀여움 | 작은 화면에서 잘 보임, 귀여움 | 고급 스킨의 "멋"이 약함, 전투 화면을 새로 짜야 함 | 보조(펫·미니게임에만) |
| 반실사 서양 판타지 | 웅장함 | 모바일 방치형에선 무겁고, 매력 캐릭터 판매에 불리 | 비추천 |

### 우리 게임만의 얼굴 (모든 그림 공통 규칙)
1. **별금속**: 장비 금속은 검푸른 금속에 별가루가 박힌 재질. 등급이 오를수록 별가루가 많아지고 빛남.
2. **단조 룬**: 갑옷·무기 이음새에 망치로 두드린 자국과, 식어 가는 쇳물처럼 금빛으로 빛나는 룬 선.
3. **빛의 대비**: 캐릭터는 따뜻한 대장간 금빛을 받고, 윤곽은 차가운 성운 보라빛. 배경은 차갑게 → 캐릭터가 항상 튀어 보임.
4. **직업 대표색**은 모든 스킨에서 포인트로 유지(아래 2장 표).

### 지금 그림과 달라지는 점
| 지금 문제 | 이번 원칙 |
|---|---|
| 직업 캐릭터 얼굴·체형·분위기가 다 비슷함 | **직업마다 고정 인물(나이·성별·얼굴·체형·색)**, 모든 스킨에서 같은 인물 |
| 스킨 등급 차이가 작음 | **등급별 "시각 예산"**(3장) — 등급이 오를수록 실루엣·재질·빛·움직임이 확실히 늘어남 |
| 최고 등급 천상에 특별한 효과 없음 | 천상은 **후광·빛의 날개/리본·떠다니는 결정·별빛 천** 필수 + 움직이는 레이어 별도 |
| 룰렛 한정이 천상보다 못함 | 한정(천공 불사조)은 **천상 위 등급**: 거대한 불꽃 날개, 흩날리는 불깃털 |
| 무기 스킨이 밋밋함 | 무기 주제를 **형태 자체로** 표현 + 상위일수록 발광·부유 파츠 |

---

## 1. 웹에서 뽑는 법

### 먼저 "스타일 고정 테스트" 4장 (본 작업 전에 꼭)
아래 4장을 뽑아 서로 같은 게임 그림처럼 보이는지 확인합니다. 마음에 드는 4장을 이후 모든 작업의 **참고 이미지**로 씁니다.
마도서 기본 스킨(4-4 첫 줄) · 달빛 늑대(7장) · 천년목 파수꾼(8장) · 은하의 항성지팡이(6장).

- **모델**
  - 캐릭터·몬스터·보스·무기: **Nano Banana** (울트라 웹 무제한). 많이 뽑고 고르기.
  - 글자가 들어가는 UI·아이콘: **GPT Image 2.6** (울트라 7일 무제한 기간에).
  - 최종본 품질 올리기: Nano Banana Pro (연간 플랜이면 무제한).
- **비율**: 캐릭터·스킨 **2:3 세로**, 몬스터 **1:1**, 보스 **1:1 또는 4:5**, 무기 **1:1**, 화면 배경 **9:16**.
- **배경**: 프롬프트대로 **단색 밝은 회색**. 투명 배경은 모델이 못 만듭니다(Claude가 지웁니다).
- **한 번에 4장** 뽑고 제일 나은 것 고르기. 같은 프롬프트로 다시 뽑기만 해도 그림체 흔들림이 잡히는 경우가 많습니다.
- **같은 인물 유지**: 직업 기본 스킨(1단계)을 먼저 확정 → 그 그림을 **참고 이미지로 올리고** 상위 스킨 프롬프트 사용.
- **방향**: 아군(직업)은 **오른쪽을 봄**, 몬스터·보스는 **왼쪽을 봄**(전투 화면 배치 그대로).

### 공통 스타일 문구 (캐릭터 프롬프트 끝에 이미 붙어 있음 — 그대로 복사하면 됩니다)
```
Nebula Forge style: premium 2D anime high-fantasy game character art, about 7 heads tall with slightly stylized heroic proportions, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, star-metal details (dark blue-black forged metal with tiny embedded starlight specks and hammer-forged rune lines glowing like cooling molten gold), warm forge-gold key light with cool nebula-violet rim light, bloom only on emissive parts, strong unique silhouette readable at small mobile size, full figure centered with generous margin, plain flat light-gray background, no ground shadow, no text, no watermark, no frame.
```

---

## 2. 직업 고정 인물 (모든 스킨에서 유지)

| 직업 | 인물 | 실루엣 키워드 | 대표색 |
|---|---|---|---|
| 워리어 | 30대 남성, 어깨 넓고 키 큼, 짧은 잿빛 갈색 머리, 왼뺨 흉터, 자신만만한 미소 | **몸보다 큰 대검**, 넓은 어깨, 무게중심 낮음 | 진홍·주황·쇠색 |
| 섀도우 | 20대 여성, 가늘고 날렵, 은발 긴 포니테일, 보라 눈, 얼굴 아래 반가면 스카프 | **앞으로 숙인 자세**, 역수 쌍단검, 휘날리는 스카프 꼬리 | 보라·흑·은 |
| 성기사 | 30대 여성, 근육질에 단단한 체격, 금발 땋은 머리, 온화하지만 엄격한 표정 | **큰 방패 + 철퇴**, 각진 판금, 정면이 넓은 실루엣 | 백색·금·하늘색 |
| 마도서 | 10대 후반 여성, 남색 긴 머리, 볼에 별 모양 주근깨, 동그란 눈 | **떠 있는 펼쳐진 마도서**, 수정 지팡이, 넓은 소매·망토 | 남색·보라·별빛 금 |
| 아처 | 20대 남성, 마른 체형, 살짝 뾰족한 귀, 땋은 갈색 머리, 침착한 눈 | **키보다 긴 장궁**, 후드 망토, 화살통 | 숲 초록·청록·가죽 갈색 |

---

## 3. 스킨 등급별 시각 예산 (가장 중요)

| 등급 | 재질·디테일 | 실루엣 | 빛 | 움직이는 효과(Claude가 붙임) |
|---|---|---|---|---|
| 기본 | 천·가죽, 수수함 | 기본 | 없음 | 없음 |
| 희귀 | 좋은 천·금속 장식 약간, 포인트 색 1개 | 작은 망토/어깨 장식 | 없음 | 없음 |
| 영웅 | 문양 새긴 금속판, 포인트 보석 | 망토·장식 추가 | 보석 하나가 은은히 빛남 | 망토 끝 살짝 흔들림 |
| 전설 | 화려한 갑옷·자수, 금박 | **상징 파츠 1개**(큰 견갑·뿔 후드 등) | 빛나는 룬 문양 | 은은한 빛 입자 |
| 신화 | 원소 주제 전체 적용(불·얼음·월식 등) | **떠다니는 장식**(룬 고리·부유 망토 끝) | 강한 발광 무늬 | 입자 흩날림 + 발밑 빛 고리 |
| 천상 | 별빛이 비치는 천, 백금 + 직업색 | **후광 + 빛의 날개 또는 빛의 리본**, 떠다니는 결정 | 몸 전체 은은한 신성광 | 날개 펄럭임·리본 흐름·별가루 낙하·후광 회전 |
| 한정(천공 불사조) | 불꽃으로 된 깃털 의상 | **거대한 불꽃 날개**, 불사조 왕관 | 흰 중심 → 금 → 진홍 불꽃 | 날개 펄럭임·불깃털 흩날림·잔불 꼬리 |

> 천상·한정은 **본체 그림 + 효과 레이어 그림(5장 참고)** 을 따로 뽑아야 움직임을 붙일 수 있습니다.

---

## 4. 직업 스킨 프롬프트 (직업 × 6등급)

각 직업은 1단계를 먼저 확정하고, 2~6단계는 1단계 그림을 참고 이미지로 올린 뒤 사용하세요.

### 4-1. 워리어 (오른쪽을 봄)
```
[기본 · 수련용 전투복] A broad-shouldered human warrior in his 30s, short ash-brown hair, scar on left cheek, confident grin, simple padded training gambeson and leather bracers, holding an oversized plain iron greatsword taller than his shoulder, heavy grounded stance, 3/4 view facing right. Nebula Forge style: premium 2D anime high-fantasy game character art, about 7 heads tall with slightly stylized heroic proportions, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, star-metal details (dark blue-black forged metal with tiny embedded starlight specks and hammer-forged rune lines glowing like cooling molten gold), warm forge-gold key light with cool nebula-violet rim light, bloom only on emissive parts, strong unique silhouette readable at small mobile size, full figure centered with generous margin, plain flat light-gray background, no ground shadow, no text, no watermark, no frame.
```
```
[희귀 · 붉은 망토 검객] Same warrior (same face, scar, body and hair as the reference), now in a fitted crimson duelist coat with a short red cape, steel pauldron on one shoulder, polished steel greatsword with a leather-wrapped grip, 3/4 view facing right. Nebula Forge style: premium 2D anime high-fantasy game character art, about 7 heads tall with slightly stylized heroic proportions, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, star-metal details (dark blue-black forged metal with tiny embedded starlight specks and hammer-forged rune lines glowing like cooling molten gold), warm forge-gold key light with cool nebula-violet rim light, bloom only on emissive parts, strong unique silhouette readable at small mobile size, full figure centered with generous margin, plain flat light-gray background, no ground shadow, no text, no watermark, no frame.
```
```
[영웅 · 서리의 수호자] Same warrior, frost-blue steel half-plate engraved with snowflake patterns, white fur mantle, an ice-blue gem on the chest that softly glows, frost-edged greatsword, 3/4 view facing right. Nebula Forge style: premium 2D anime high-fantasy game character art, about 7 heads tall with slightly stylized heroic proportions, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, star-metal details (dark blue-black forged metal with tiny embedded starlight specks and hammer-forged rune lines glowing like cooling molten gold), warm forge-gold key light with cool nebula-violet rim light, bloom only on emissive parts, strong unique silhouette readable at small mobile size, full figure centered with generous margin, plain flat light-gray background, no ground shadow, no text, no watermark, no frame.
```
```
[전설 · 용왕의 중갑] Same warrior, massive dark-red dragon-scale plate armor, huge dragon-skull pauldrons with horns as the signature silhouette, gold filigree, glowing ember runes along the armor seams, dragon-bone greatsword with a molten core line, 3/4 view facing right. Nebula Forge style: premium 2D anime high-fantasy game character art, about 7 heads tall with slightly stylized heroic proportions, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, star-metal details (dark blue-black forged metal with tiny embedded starlight specks and hammer-forged rune lines glowing like cooling molten gold), warm forge-gold key light with cool nebula-violet rim light, bloom only on emissive parts, strong unique silhouette readable at small mobile size, full figure centered with generous margin, plain flat light-gray background, no ground shadow, no text, no watermark, no frame.
```
```
[신화 · 폭풍 군주의 갑주] Same warrior, storm-king armor of dark steel and electric-blue crystal, a torn cape that floats upward as if caught in wind, three small rune rings orbiting the greatsword blade, crackling lightning veins glowing across armor and blade, 3/4 view facing right. Nebula Forge style: premium 2D anime high-fantasy game character art, about 7 heads tall with slightly stylized heroic proportions, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, star-metal details (dark blue-black forged metal with tiny embedded starlight specks and hammer-forged rune lines glowing like cooling molten gold), warm forge-gold key light with cool nebula-violet rim light, bloom only on emissive parts, strong unique silhouette readable at small mobile size, full figure centered with generous margin, plain flat light-gray background, no ground shadow, no text, no watermark, no frame.
```
```
[천상 · 성천 군주의 갑주] Same warrior, celestial sovereign armor of white-gold and crimson, fabric that shows a starry night sky inside its folds, a rotating halo of light behind his head, two wide wings made of pure golden light from his back, floating star-crystal shards around him, the greatsword blade made of condensed starlight, divine soft glow over the whole figure, 3/4 view facing right. Nebula Forge style: premium 2D anime high-fantasy game character art, about 7 heads tall with slightly stylized heroic proportions, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, star-metal details (dark blue-black forged metal with tiny embedded starlight specks and hammer-forged rune lines glowing like cooling molten gold), warm forge-gold key light with cool nebula-violet rim light, bloom only on emissive parts, strong unique silhouette readable at small mobile size, full figure centered with generous margin, plain flat light-gray background, no ground shadow, no text, no watermark, no frame.
```

### 4-2. 섀도우 (오른쪽을 봄)
```
[기본 · 그림자 수련복] A slender agile human assassin woman in her 20s, long silver hair in a high ponytail, violet eyes, a dark half-mask scarf over her nose and mouth with long trailing ends, simple black training wraps, two plain daggers held in reverse grip, low forward-leaning stance, 3/4 view facing right. Nebula Forge style: premium 2D anime high-fantasy game character art, about 7 heads tall with slightly stylized heroic proportions, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, star-metal details (dark blue-black forged metal with tiny embedded starlight specks and hammer-forged rune lines glowing like cooling molten gold), warm forge-gold key light with cool nebula-violet rim light, bloom only on emissive parts, strong unique silhouette readable at small mobile size, full figure centered with generous margin, plain flat light-gray background, no ground shadow, no text, no watermark, no frame.
```
```
[희귀 · 밤길의 추적자] Same assassin, hooded dark-violet leather tracker coat, belt of throwing knives, steel-tipped boots, sharper daggers, 3/4 view facing right. Nebula Forge style: premium 2D anime high-fantasy game character art, about 7 heads tall with slightly stylized heroic proportions, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, star-metal details (dark blue-black forged metal with tiny embedded starlight specks and hammer-forged rune lines glowing like cooling molten gold), warm forge-gold key light with cool nebula-violet rim light, bloom only on emissive parts, strong unique silhouette readable at small mobile size, full figure centered with generous margin, plain flat light-gray background, no ground shadow, no text, no watermark, no frame.
```
```
[영웅 · 달그림자 자객] Same assassin, sleek moon-silver armor plates over black cloth, crescent-moon motifs, a moonstone on her forehead that softly glows, curved crescent daggers, 3/4 view facing right. Nebula Forge style: premium 2D anime high-fantasy game character art, about 7 heads tall with slightly stylized heroic proportions, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, star-metal details (dark blue-black forged metal with tiny embedded starlight specks and hammer-forged rune lines glowing like cooling molten gold), warm forge-gold key light with cool nebula-violet rim light, bloom only on emissive parts, strong unique silhouette readable at small mobile size, full figure centered with generous margin, plain flat light-gray background, no ground shadow, no text, no watermark, no frame.
```
```
[전설 · 월식의 까마귀] Same assassin, a dramatic raven-feather mantle as the signature silhouette, raven skull mask on the side of her head, black-violet armor with glowing purple rune lines, daggers shaped like raven talons, 3/4 view facing right. Nebula Forge style: premium 2D anime high-fantasy game character art, about 7 heads tall with slightly stylized heroic proportions, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, star-metal details (dark blue-black forged metal with tiny embedded starlight specks and hammer-forged rune lines glowing like cooling molten gold), warm forge-gold key light with cool nebula-violet rim light, bloom only on emissive parts, strong unique silhouette readable at small mobile size, full figure centered with generous margin, plain flat light-gray background, no ground shadow, no text, no watermark, no frame.
```
```
[신화 · 혈월 군주의 암의] Same assassin, blood-moon themed dark-crimson and black outfit, a blood-red crescent floating behind her, scarf ends that float and drift like smoke, red mist swirling at her feet, daggers glowing crimson, 3/4 view facing right. Nebula Forge style: premium 2D anime high-fantasy game character art, about 7 heads tall with slightly stylized heroic proportions, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, star-metal details (dark blue-black forged metal with tiny embedded starlight specks and hammer-forged rune lines glowing like cooling molten gold), warm forge-gold key light with cool nebula-violet rim light, bloom only on emissive parts, strong unique silhouette readable at small mobile size, full figure centered with generous margin, plain flat light-gray background, no ground shadow, no text, no watermark, no frame.
```
```
[천상 · 백야 황제의 암의] Same assassin, white-night empress attire of pearl-white and violet with silver star embroidery, a thin halo ring of moonlight behind her, long flowing ribbons of pale light that drift around her body, floating moon-crystal shards, twin daggers of crystallized moonlight, divine soft glow, 3/4 view facing right. Nebula Forge style: premium 2D anime high-fantasy game character art, about 7 heads tall with slightly stylized heroic proportions, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, star-metal details (dark blue-black forged metal with tiny embedded starlight specks and hammer-forged rune lines glowing like cooling molten gold), warm forge-gold key light with cool nebula-violet rim light, bloom only on emissive parts, strong unique silhouette readable at small mobile size, full figure centered with generous margin, plain flat light-gray background, no ground shadow, no text, no watermark, no frame.
```

### 4-3. 성기사 (오른쪽을 봄)
```
[기본 · 순례자의 사슬옷] A sturdy muscular human paladin woman in her 30s, braided blond hair, kind but stern face, simple chainmail with a plain white tabard, round wooden shield, plain flanged mace, wide stable stance, 3/4 view facing right. Nebula Forge style: premium 2D anime high-fantasy game character art, about 7 heads tall with slightly stylized heroic proportions, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, star-metal details (dark blue-black forged metal with tiny embedded starlight specks and hammer-forged rune lines glowing like cooling molten gold), warm forge-gold key light with cool nebula-violet rim light, bloom only on emissive parts, strong unique silhouette readable at small mobile size, full figure centered with generous margin, plain flat light-gray background, no ground shadow, no text, no watermark, no frame.
```
```
[희귀 · 은빛 성전사] Same paladin, polished silver plate armor with a blue tabard, kite shield with a simple sun emblem, steel mace, 3/4 view facing right. Nebula Forge style: premium 2D anime high-fantasy game character art, about 7 heads tall with slightly stylized heroic proportions, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, star-metal details (dark blue-black forged metal with tiny embedded starlight specks and hammer-forged rune lines glowing like cooling molten gold), warm forge-gold key light with cool nebula-violet rim light, bloom only on emissive parts, strong unique silhouette readable at small mobile size, full figure centered with generous margin, plain flat light-gray background, no ground shadow, no text, no watermark, no frame.
```
```
[영웅 · 황금 사자 기사] Same paladin, gold-trimmed plate armor, lion-head pauldrons, red cape, tower shield with a roaring golden lion relief, the lion's eyes glow softly, 3/4 view facing right. Nebula Forge style: premium 2D anime high-fantasy game character art, about 7 heads tall with slightly stylized heroic proportions, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, star-metal details (dark blue-black forged metal with tiny embedded starlight specks and hammer-forged rune lines glowing like cooling molten gold), warm forge-gold key light with cool nebula-violet rim light, bloom only on emissive parts, strong unique silhouette readable at small mobile size, full figure centered with generous margin, plain flat light-gray background, no ground shadow, no text, no watermark, no frame.
```
```
[전설 · 여명의 성역] Same paladin, ornate dawn-colored white-and-rose-gold armor, a sunburst crest rising behind her helmet as the signature silhouette, glowing holy script along the shield rim, mace with a radiant crystal head, 3/4 view facing right. Nebula Forge style: premium 2D anime high-fantasy game character art, about 7 heads tall with slightly stylized heroic proportions, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, star-metal details (dark blue-black forged metal with tiny embedded starlight specks and hammer-forged rune lines glowing like cooling molten gold), warm forge-gold key light with cool nebula-violet rim light, bloom only on emissive parts, strong unique silhouette readable at small mobile size, full figure centered with generous margin, plain flat light-gray background, no ground shadow, no text, no watermark, no frame.
```
```
[신화 · 심판관의 성갑] Same paladin, judgment-themed heavy armor of white marble and gold, a set of floating golden scales and two small orbiting holy seals, cape ends floating upward, intense glowing runes, beams of light leaking between armor plates, 3/4 view facing right. Nebula Forge style: premium 2D anime high-fantasy game character art, about 7 heads tall with slightly stylized heroic proportions, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, star-metal details (dark blue-black forged metal with tiny embedded starlight specks and hammer-forged rune lines glowing like cooling molten gold), warm forge-gold key light with cool nebula-violet rim light, bloom only on emissive parts, strong unique silhouette readable at small mobile size, full figure centered with generous margin, plain flat light-gray background, no ground shadow, no text, no watermark, no frame.
```
```
[천상 · 태양 성역의 수호자] Same paladin, celestial sun-sanctuary armor of white-gold, a large rotating sun halo behind her, six small wings of golden light on her back, a shield that is a disc of pure sunlight, floating sun-crystal shards, starry light inside her cape, divine glow over the whole figure, 3/4 view facing right. Nebula Forge style: premium 2D anime high-fantasy game character art, about 7 heads tall with slightly stylized heroic proportions, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, star-metal details (dark blue-black forged metal with tiny embedded starlight specks and hammer-forged rune lines glowing like cooling molten gold), warm forge-gold key light with cool nebula-violet rim light, bloom only on emissive parts, strong unique silhouette readable at small mobile size, full figure centered with generous margin, plain flat light-gray background, no ground shadow, no text, no watermark, no frame.
```

### 4-4. 마도서 (오른쪽을 봄)
```
[기본 · 견습 마법사의 옷] A young human mage girl in her late teens, long indigo hair, star-shaped freckles on her cheeks, round bright eyes, simple apprentice robe with rolled sleeves, a small floating open spellbook beside her, a plain wooden staff with a tiny crystal, 3/4 view facing right. Nebula Forge style: premium 2D anime high-fantasy game character art, about 7 heads tall with slightly stylized heroic proportions, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, star-metal details (dark blue-black forged metal with tiny embedded starlight specks and hammer-forged rune lines glowing like cooling molten gold), warm forge-gold key light with cool nebula-violet rim light, bloom only on emissive parts, strong unique silhouette readable at small mobile size, full figure centered with generous margin, plain flat light-gray background, no ground shadow, no text, no watermark, no frame.
```
```
[희귀 · 푸른 탑의 학자] Same mage, blue scholar robe with silver trim and a short capelet, round glasses pushed on her head, scroll case at her hip, staff with a blue crystal, 3/4 view facing right. Nebula Forge style: premium 2D anime high-fantasy game character art, about 7 heads tall with slightly stylized heroic proportions, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, star-metal details (dark blue-black forged metal with tiny embedded starlight specks and hammer-forged rune lines glowing like cooling molten gold), warm forge-gold key light with cool nebula-violet rim light, bloom only on emissive parts, strong unique silhouette readable at small mobile size, full figure centered with generous margin, plain flat light-gray background, no ground shadow, no text, no watermark, no frame.
```
```
[영웅 · 비취 예언자의 예복] Same mage, jade-green prophet robes with gold embroidery, jade beads, a jade crystal orb on the staff that softly glows, the floating book has jade covers, 3/4 view facing right. Nebula Forge style: premium 2D anime high-fantasy game character art, about 7 heads tall with slightly stylized heroic proportions, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, star-metal details (dark blue-black forged metal with tiny embedded starlight specks and hammer-forged rune lines glowing like cooling molten gold), warm forge-gold key light with cool nebula-violet rim light, bloom only on emissive parts, strong unique silhouette readable at small mobile size, full figure centered with generous margin, plain flat light-gray background, no ground shadow, no text, no watermark, no frame.
```
```
[전설 · 천체의 대현자] Same mage, deep-indigo archmage robe covered with embroidered constellations, a tall brass astrolabe ring floating behind her shoulders as the signature silhouette, glowing star runes on the hem, staff topped with a small planet, 3/4 view facing right. Nebula Forge style: premium 2D anime high-fantasy game character art, about 7 heads tall with slightly stylized heroic proportions, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, star-metal details (dark blue-black forged metal with tiny embedded starlight specks and hammer-forged rune lines glowing like cooling molten gold), warm forge-gold key light with cool nebula-violet rim light, bloom only on emissive parts, strong unique silhouette readable at small mobile size, full figure centered with generous margin, plain flat light-gray background, no ground shadow, no text, no watermark, no frame.
```
```
[신화 · 불사조의 대마도사] Same mage, phoenix-themed crimson-and-gold robe with flame-shaped sleeves, burning feathers drifting around her, the floating spellbook wreathed in fire, a ring of fire runes orbiting her, staff with a phoenix head, 3/4 view facing right. Nebula Forge style: premium 2D anime high-fantasy game character art, about 7 heads tall with slightly stylized heroic proportions, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, star-metal details (dark blue-black forged metal with tiny embedded starlight specks and hammer-forged rune lines glowing like cooling molten gold), warm forge-gold key light with cool nebula-violet rim light, bloom only on emissive parts, strong unique silhouette readable at small mobile size, full figure centered with generous margin, plain flat light-gray background, no ground shadow, no text, no watermark, no frame.
```
```
[천상 · 성천 황제의 법의] Same mage, celestial empress robe of white and deep indigo, fabric showing a real starry galaxy inside it, a rotating halo of tiny stars, three floating spellbooks orbiting her with glowing pages, long ribbons of starlight drifting from her shoulders, staff tipped with a miniature sun, divine glow, 3/4 view facing right. Nebula Forge style: premium 2D anime high-fantasy game character art, about 7 heads tall with slightly stylized heroic proportions, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, star-metal details (dark blue-black forged metal with tiny embedded starlight specks and hammer-forged rune lines glowing like cooling molten gold), warm forge-gold key light with cool nebula-violet rim light, bloom only on emissive parts, strong unique silhouette readable at small mobile size, full figure centered with generous margin, plain flat light-gray background, no ground shadow, no text, no watermark, no frame.
```

### 4-5. 아처 (오른쪽을 봄)
```
[기본 · 초보 사냥꾼의 옷] A lean young human archer man in his 20s, slightly pointed ears, braided brown hair, calm eyes, simple green hooded cloak and leather vest, plain wooden longbow taller than him, quiver on his back, 3/4 view facing right. Nebula Forge style: premium 2D anime high-fantasy game character art, about 7 heads tall with slightly stylized heroic proportions, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, star-metal details (dark blue-black forged metal with tiny embedded starlight specks and hammer-forged rune lines glowing like cooling molten gold), warm forge-gold key light with cool nebula-violet rim light, bloom only on emissive parts, strong unique silhouette readable at small mobile size, full figure centered with generous margin, plain flat light-gray background, no ground shadow, no text, no watermark, no frame.
```
```
[희귀 · 숲의 순찰자] Same archer, forest-ranger outfit with leaf-patterned cloak, leather bracer with a bronze buckle, reinforced recurve longbow, 3/4 view facing right. Nebula Forge style: premium 2D anime high-fantasy game character art, about 7 heads tall with slightly stylized heroic proportions, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, star-metal details (dark blue-black forged metal with tiny embedded starlight specks and hammer-forged rune lines glowing like cooling molten gold), warm forge-gold key light with cool nebula-violet rim light, bloom only on emissive parts, strong unique silhouette readable at small mobile size, full figure centered with generous margin, plain flat light-gray background, no ground shadow, no text, no watermark, no frame.
```
```
[영웅 · 붉은 망토 사냥꾼] Same archer, crimson long hunter cloak with a fur collar, dark leather armor, a glowing ruby set into the bow grip, red-fletched arrows, 3/4 view facing right. Nebula Forge style: premium 2D anime high-fantasy game character art, about 7 heads tall with slightly stylized heroic proportions, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, star-metal details (dark blue-black forged metal with tiny embedded starlight specks and hammer-forged rune lines glowing like cooling molten gold), warm forge-gold key light with cool nebula-violet rim light, bloom only on emissive parts, strong unique silhouette readable at small mobile size, full figure centered with generous margin, plain flat light-gray background, no ground shadow, no text, no watermark, no frame.
```
```
[전설 · 왕실의 명궁] Same archer, royal marksman uniform of navy and gold, a tall feathered royal plume and long tailcoat as the signature silhouette, gilded longbow with glowing gold string, 3/4 view facing right. Nebula Forge style: premium 2D anime high-fantasy game character art, about 7 heads tall with slightly stylized heroic proportions, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, star-metal details (dark blue-black forged metal with tiny embedded starlight specks and hammer-forged rune lines glowing like cooling molten gold), warm forge-gold key light with cool nebula-violet rim light, bloom only on emissive parts, strong unique silhouette readable at small mobile size, full figure centered with generous margin, plain flat light-gray background, no ground shadow, no text, no watermark, no frame.
```
```
[신화 · 비취 숲의 파수꾼] Same archer, living-jade armor grown from leaves and vines, floating glowing leaves circling him, a bow made of a living jade branch with blossoms, green spirit wisps at his feet, 3/4 view facing right. Nebula Forge style: premium 2D anime high-fantasy game character art, about 7 heads tall with slightly stylized heroic proportions, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, star-metal details (dark blue-black forged metal with tiny embedded starlight specks and hammer-forged rune lines glowing like cooling molten gold), warm forge-gold key light with cool nebula-violet rim light, bloom only on emissive parts, strong unique silhouette readable at small mobile size, full figure centered with generous margin, plain flat light-gray background, no ground shadow, no text, no watermark, no frame.
```
```
[천상 · 천공의 명사수] Same archer, celestial sky-marksman armor of white, teal and gold, a halo of wind-light, two wings made of translucent sky-blue light feathers, a longbow formed from a crescent of starlight with a beam string, floating feather-shaped crystals, divine glow, 3/4 view facing right. Nebula Forge style: premium 2D anime high-fantasy game character art, about 7 heads tall with slightly stylized heroic proportions, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, star-metal details (dark blue-black forged metal with tiny embedded starlight specks and hammer-forged rune lines glowing like cooling molten gold), warm forge-gold key light with cool nebula-violet rim light, bloom only on emissive parts, strong unique silhouette readable at small mobile size, full figure centered with generous margin, plain flat light-gray background, no ground shadow, no text, no watermark, no frame.
```

### 4-6. 한정 · 천공 불사조 (천상보다 위)
```
[천공 불사조 · {직업}] Same {class} character (use the reference), wearing a legendary phoenix outfit made of layered flame feathers in white-hot core, gold and crimson, a phoenix crown, TWO HUGE FLAME WINGS spreading wider than the body, burning feathers drifting off the wings, embers trailing from the cape, the class weapon reforged as a phoenix weapon, intense heroic presence that clearly outshines a normal top-tier outfit, 3/4 view facing right. Nebula Forge style: premium 2D anime high-fantasy game character art, about 7 heads tall with slightly stylized heroic proportions, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, star-metal details (dark blue-black forged metal with tiny embedded starlight specks and hammer-forged rune lines glowing like cooling molten gold), warm forge-gold key light with cool nebula-violet rim light, bloom only on emissive parts, strong unique silhouette readable at small mobile size, full figure centered with generous margin, plain flat light-gray background, no ground shadow, no text, no watermark, no frame.
```
`{직업}` 자리에: 워리어 = greatsword warrior / 섀도우 = twin-dagger assassin / 성기사 = shield-and-mace paladin / 마도서 = spellbook mage / 아처 = longbow archer.

### 4-7. 시즌2 · 월식의 궁정 (천상급)
```
[{스킨명}] Same {class} character, eclipse-court royal attire of black, deep violet and silver, a black sun with a glowing silver corona floating behind the head, crescent-shaped ornaments, drifting shadow-silver particles, the weapon shaped by an eclipse motif, 3/4 view facing right. Nebula Forge style: premium 2D anime high-fantasy game character art, about 7 heads tall with slightly stylized heroic proportions, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, star-metal details (dark blue-black forged metal with tiny embedded starlight specks and hammer-forged rune lines glowing like cooling molten gold), warm forge-gold key light with cool nebula-violet rim light, bloom only on emissive parts, strong unique silhouette readable at small mobile size, full figure centered with generous margin, plain flat light-gray background, no ground shadow, no text, no watermark, no frame.
```
스킨명: 월식의 검왕(워리어) · 흑월의 밀사(섀도우) · 월륜의 수호자(성기사) · 일식의 점성술사(마도서) · 그믐의 별사수(아처)

---

## 5. 움직이는 효과용 레이어 (천상·한정·시즌 전용)

본체와 **같은 크기·같은 구도**로, 효과만 따로 뽑습니다. Claude가 AutoSprite/코드로 펄럭임·흩날림을 붙입니다.
```
[날개 레이어] Only the pair of {golden light / sky-blue light / flame} wings from the reference image, same size and position, no character, wings spread, plain flat dark background (#202020), no text.
```
```
[후광 레이어] Only the {sun / moon / star} halo ring from the reference image, front view, same size, plain flat dark background (#202020), no text.
```
```
[입자 레이어] A loose scatter of {star dust / burning feathers / moon crystals / glowing leaves} particles of varied sizes on a plain flat dark background (#202020), no character, no text.
```

---

## 6. 무기 스킨 (직업 × 6종, 아이콘·전투 공용)

주제 → 형태: **불사조**=깃털·불꽃 날, **빙해**=파도·얼음 결정, **비취**=가시 덩굴·옥, **월식**=초승달·검은 태양, **여명**=새벽빛 금·날개, **은하**=별·성운이 박힌 결정.
뒤로 갈수록 상위입니다(발광·떠다니는 파츠가 늘어남).
```
[{무기명}] A single {weapon type} weapon, {theme description}, displayed diagonally from bottom-left to top-right, whole weapon visible, ornate high-fantasy design with a distinctive silhouette, forged star-metal with hammer marks and glowing rune lines, glow strength matching its tier, premium 2D anime game item art with clean lineart and crisp cel shading plus painted highlights, plain flat light-gray background, no hand, no text, no watermark.
```
| 직업(무기 종류) | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|
| 워리어 (greatsword) | 불사조의 송곳니 | 빙해 절단검 | 비취 가시대검 | 월식의 파쇄검 | 여명의 왕검 | 은하의 별가름검 |
| 섀도우 (pair of daggers) | 홍련의 쌍아 | 빙조의 비수 | 비취 독가시 | 자월 쌍월도 | 여명날개 쌍검 | 은하 균열쌍검 |
| 성기사 (flanged mace) | 불사조의 쇠부리 | 빙해의 파도추 | 비취 가시철퇴 | 월식의 심판추 | 여명의 성좌철퇴 | 은하의 별망치 |
| 마도서 (staff) | 홍련의 불씨지팡이 | 빙해의 물결지팡이 | 비취의 뿌리지팡이 | 월식의 초승지팡이 | 여명의 천문지팡이 | 은하의 항성지팡이 |
| 아처 (longbow) | 불사조의 날개활 | 빙해의 파도활 | 비취의 가시활 | 월식의 음영궁 | 여명의 천익궁 | 은하의 유성궁 |

`{theme description}` 예시:
- 1 불사조: `blade shaped like a phoenix feather with flickering flame edges, crimson and gold`
- 2 빙해: `forged from ocean ice with frozen wave crests along the edge, sea-blue crystal`
- 3 비취: `carved from glowing jade wrapped in living thorn vines`
- 4 월식: `black metal with a crescent-moon cut and a dark sun gem with a silver corona`
- 5 여명: `dawn-gold metal with small feathered wings at the guard, soft sunrise glow`
- 6 은하: `a translucent crystal core holding a swirling nebula and tiny stars, two small star fragments floating beside it`

---

## 7. 몬스터 (왼쪽을 봄, 1:1)
```
[{이름}] {description}, a {role} monster, 3/4 view facing left, full body, stylized anime high-fantasy creature design with bold readable shapes, menacing but appealing, clean thin dark-brown lineart, crisp cel shading with soft painted gradients, cool nebula-violet rim light, glowing eyes or markings as the focal point, plain flat light-gray background, no ground shadow, no text, no watermark.
```
역할 표현: striker(공격형) = `agile, lunging pose, sharp claws or blades` / guard(방어형) = `bulky, armored, braced stance` / healer(회복형) = `glowing green-gold aura, calm floating pose` / normal = `neutral idle pose`.

| 지역 | 몬스터 (설명) |
|---|---|
| 별이슬 초원 | 달빛 늑대(`silver-blue wolf with moonlight fur glow`), 바위등 멧돼지(`boar with mossy stone plates on its back`), 뿔토끼(`round rabbit with a single crystal horn`) |
| 속삭이는 어둠숲 | 독버섯 고블린(`goblin wearing a spotted toxic mushroom cap`), 그늘 거미(`dark forest spider with glowing spore dots`), 뒤틀린 나무정령(`twisted tree spirit with glowing green eyes`) |
| 황혼의 바위협곡 | 사막 전갈(`sandstone-armored scorpion`), 모래 자칼(`lean jackal with sand-dust trail`), 협곡 도적 코볼트(`small kobold bandit with scarf and dagger`) |
| 침묵의 안개늪 | 독늪 두꺼비(`fat swamp toad with toxic green sacs`), 수렁 뱀(`muddy serpent with glowing eyes`), 이끼 망자(`moss-covered undead shambler`) |
| 잿불 용암동굴 | 잿불 임프(`small fire imp with ember wings`), 용암 사냥개(`hound with cracked lava skin`), 화산 갑충(`volcanic beetle with obsidian shell`) |
| 영원의 설원 | 설원 늑대(`white snow wolf with frost breath`), 빙정 박쥐(`bat with ice-crystal wings`), 얼음 트롤(`hulking ice troll with frozen club`) |
| 잊힌 왕의 폐허성 | 해골 병사(`skeleton soldier with rusted shield`), 성벽 가고일(`stone gargoyle with cracked wings`), 유령 기사(`translucent ghost knight with spectral lance`) |
| 공허의 마왕성 | 흑철 지옥사냥개(`black-iron hellhound with burning eyes`), 붉은 사슬 집행자(`executioner wrapped in red chains`), 마왕성의 화염술사(`demonic fire sorcerer in black robes`) |
| 천공의 성역 | 황금 날개 사자(`golden winged lion`), 성역의 천구 수호체(`floating celestial orb guardian with rotating rings`), 광휘의 창기사(`radiant lancer knight of white gold`) |

---

## 8. 보스 (왼쪽을 봄, 1:1 또는 4:5, 몬스터보다 웅장하게)
```
[{보스명}] A colossal boss: {description}, imposing low-angle heroic composition, 3/4 view facing left, full body, glowing signature weak point, strong silhouette readable at small size, premium 2D anime high-fantasy boss art, clean thin dark-brown lineart, crisp cel shading with dramatic painted lighting, warm forge-gold key light and cool nebula-violet rim light, bloom only on glowing parts, plain flat light-gray background, no ground shadow, no text, no watermark.
```
| 보스 | 설명 |
|---|---|
| 별뿔의 수호왕 | `an ancient stag king with huge star-crystal antlers and a mane of moonlight` |
| 천년목 파수꾼 | `a thousand-year-old tree giant with a glowing amber heart and mushroom-covered shoulders` |
| 사암의 거신 | `a sandstone colossus carved with ruined kingdom glyphs, glowing gold eye slit` |
| 늪의 삼두 히드라 | `a three-headed swamp hydra with mossy scales and toxic green breath` |
| 용암 심장의 거인 | `a magma giant with a visible molten heart and obsidian armor plates` |
| 빙하의 맘모스 | `an ancient glacier mammoth with ice-crystal tusks and a frozen temple on its back` |
| 망국의 불사왕 | `an undying skeleton king in rotted royal regalia with a spectral blue crown flame` |
| 흑철왕 바알고르 | `a black-iron demon dragon king with molten red cracks and a crown of chains` |
| 여섯 날개의 성역 군주 | `a six-winged celestial sovereign of white gold with a radiant halo and floating sacred blades` |

---

## 9. UI (버튼은 지금처럼 단순 CSS 유지 — 그림 버튼은 이음새 선이 생김)

그림으로 바꿀 가치가 큰 것만:
```
[스킨 등급 카드 테두리 · {등급}] An ornate fantasy card frame border for a {grade} tier item, empty transparent-looking center area filled with flat dark gray, frame only, {grade style}, symmetrical, forged star-metal and gold, premium 2D anime fantasy mobile game UI, crisp edges, no text, no watermark.
```
등급 스타일: 기본 `plain worn wood` / 희귀 `polished blue steel` / 영웅 `purple enamel with silver` / 전설 `ornate gold with ruby` / 신화 `red-gold with flame filigree` / 천상 `white-gold with star crystals and a halo crest` / 한정 `phoenix flame gold with feather wings at the top corners`.
```
[하단 메뉴 아이콘 세트] A set of six matching fantasy game menu icons in one image arranged in a single row: adventure (compass), growth (upward chevrons), town (castle), skills (spellbook), dungeon (gate), shop (treasure chest), consistent forged gold-and-nebula-violet style, clean lineart and cel shading, soft glow, plain flat dark background, no text.
```
```
[재화 아이콘] Three matching fantasy currency icons in a row: gold coin with a star, blue diamond gem, purple nebula ore crystal, premium 2D anime fantasy item style with clean lineart and cel shading, soft glow, plain flat dark background, no text.
```
```
[로비 배경 · 9:16] A cozy fantasy forge town square at twilight under a nebula sky, a giant glowing anvil monument in the center, warm lantern light, premium 2D anime fantasy background painting, cool nebula colors with warm forge lights, empty foreground space for UI, no characters, no text.
```

---

## 10. 다 뽑은 뒤

1. 고른 그림을 이름 붙여 저장: `skin-warrior-6.png`, `weapon-mage-4.png`, `mob-별이슬-뿔토끼.png`, `boss-히드라.png`, `fx-wings-mage-6.png` 처럼.
2. 한 zip으로 묶어 **test1에 새 이름으로** 올리기(기준판 zip은 절대 지우지 않기).
3. Claude에게 "올렸어"라고 말하면: 배경 제거(1크레딧) → 애니메이션 시트(AutoSprite 2~3크레딧) → 게임 그림 규격으로 변환 → 등급 효과(날개·후광·입자) 코드 적용 → 검수 → 서버 적용.

**추천 순서**: 1장의 스타일 고정 테스트 4장 → 한 직업(예: 마도서) 6등급 + 무기 6종 + 한정 스킨을 먼저 끝내서 게임에 넣어 보고, 마음에 들면 나머지 직업으로 확장.
