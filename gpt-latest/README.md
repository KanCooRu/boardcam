# 최신판 받는 법 (GPT·Claude 공용)

이 폴더는 **지금 서버(nebula-forge.net)에 올라가 있는 최신판**을 만드는 재료입니다.
큰 그림 파일은 이미 Release `test1`의 기준판 zip에 들어 있어서, 여기에는 **바뀐 파일만** 있습니다.

- 현재 최신판: **v166-fix13n** (변경 내용은 `changes/NebulaForge-Web-v166/수정-내역.md` 맨 위)

## 최신판 만드는 순서 (작업 시작 전에 꼭)
1. Release `test1`에서 `NebulaForge-Web-v166-fix13-target-only.zip`(기준판)을 받아 풉니다.
   → `NebulaForge-Web-v166/` 폴더가 생깁니다.
2. 이 폴더의 `changes/NebulaForge-Web-v166/` 안의 파일을 같은 경로에 **덮어씁니다**.
3. `DELETE.txt`에 적힌 파일을 지웁니다.
4. 이것이 최신판입니다. 여기서 작업을 시작하세요.

기준판 zip을 그대로 쓰거나, 예전에 받은 zip에서 시작하면 최신 수정(2초 딜레이 수정, 랭킹, 기사 정보 카드, 광부, 스킬 이펙트 등)이 사라집니다.

## 작업을 마치면
- Release `test1`에 **새 이름**으로 올립니다. 예: `NebulaForge-Web-v166-fix13i-작업내용.zip`
- 기존 자산을 덮어쓰거나 지우지 않습니다.
- **`NebulaForge-Web-v166-fix13-target-only.zip`은 절대 지우지 마세요.** 서버가 이 파일로 빌드합니다.
- 텍스트 파일은 LF 줄바꿈으로 저장합니다.

## Claude가 하는 일
올라온 zip을 받아 검수하고, 최신판과 병합해 서버에 적용한 뒤 이 폴더를 새 최신판으로 갱신합니다.
