# TTS Player

텍스트를 입력하면 음성으로 바꿔 재생하는 Windows · macOS 데스크톱 앱입니다. 음성 엔진은 설정에서 고릅니다.

> **안내**
> - 개인적으로 쓰려고 만든 앱입니다. 다른 사람이 쓰는 것을 전제로 만들지 않았기 때문에 지원이나 업데이트를 약속하지 않습니다.
> - 코드는 AI(Anthropic의 Claude)를 사용해 작성했습니다. 동작은 직접 확인했지만, 사용하기 전에 코드를 검토하시기 바랍니다.

| 엔진 | 동작 | 특징 |
|---|---|---|
| **Supertonic** (기본) | 이 PC의 CPU에서 [Supertonic-3](https://huggingface.co/Supertone/supertonic-3) 모델 실행 | 자연스러운 음성, 오프라인 동작. 처음 쓸 때 모델(약 385MB)을 내려받음 |
| **TTS 서버** | 지정한 HTTP 서버에 요청 (로컬 또는 내부망) | 서버 성능에 따라 가장 빠름 |
| **OS 기본 음성** | Windows SAPI / macOS `say` | 설치·다운로드 없음. 음질은 기계음에 가까움 |

## 설치

[Releases](../../releases)에서 운영체제에 맞는 파일을 받습니다.

- **Windows (x64):** `TTS-Player-<버전>-win-x64.exe`. 설치 없이 바로 실행되는 단일 실행 파일입니다. 처음 실행할 때 압축을 푸느라 몇 초 걸립니다.
- **macOS (Apple Silicon):** `TTS-Player-<버전>-mac-arm64.dmg`. 코드 서명이 없어서 처음 열 때 "손상되었습니다" 또는 "확인되지 않은 개발자" 경고가 나옵니다. 앱을 응용 프로그램 폴더로 옮긴 뒤 터미널에서 아래를 한 번 실행하세요.
  ```sh
  xattr -cr "/Applications/TTS Player.app"
  ```

Intel Mac은 빌드를 제공하지 않습니다. onnxruntime-node가 Intel Mac용 바이너리를 제공하지 않아 Supertonic을 쓸 수 없기 때문입니다.

## 사용법

- 텍스트 입력 후 **Enter** 또는 **▶**: 기록에 쌓이고 바로 재생, 입력창은 비워짐
- **Shift+Enter**: 줄바꿈
- 기록 클릭: 다시 재생 (재생 중인 기록을 다시 누르면 정지)
- **■**: 정지
- 오류가 난 기록을 클릭하면 다시 요청
- 위쪽 **선택**: 기록을 눌러 여러 개 고른 뒤 **삭제** (또는 **Delete** 키). **전체 선택** 후 삭제하면 기록이 모두 지워져 처음 상태로 돌아감. **완료** 또는 **Esc**로 끝내기
- 기록과 음성은 메모리에만 있어 앱을 닫으면 사라짐
- 오른쪽 위 **⚙**: 설정 (처음 실행하면 자동으로 열림)
- 위쪽 **🎙 가상 마이크**: TTS 소리를 다른 앱의 마이크 입력으로 보냄 (아래 참고)

### 가상 마이크

TTS 소리를 Discord, Zoom, 게임 음성 채팅 같은 앱에 **마이크처럼** 넣는 기능입니다. OBS 같은 다른 프로그램 없이 앱 안에서 바로 보냅니다.

> [!IMPORTANT]
> **가상 오디오 드라이버를 설치한 경우에만 쓸 수 있습니다.** 앱은 스스로 마이크 장치를 만들 수 없어서, 소리를 받아 마이크로 내보내 주는 드라이버가 필요합니다. 드라이버가 없으면 버튼을 눌러도 켜지지 않고 설치 안내가 나옵니다.
>
> | OS | 드라이버 (무료) | 앱에서 보낼 장치 | 다른 앱의 마이크 |
> |---|---|---|---|
> | Windows | [VB-CABLE](https://vb-audio.com/Cable/) | `CABLE Input` | `CABLE Output` |
> | macOS | [BlackHole](https://github.com/ExistentialAudio/BlackHole) (2ch) | `BlackHole 2ch` | `BlackHole 2ch` |
>
> 드라이버는 각 제작사의 소프트웨어이며 이 프로젝트와 관계없습니다. 설치와 사용은 각 제작사의 안내와 라이선스를 따르세요.

사용 순서

1. 위 표의 드라이버를 설치합니다 (설치 후 재부팅이 필요할 수 있음).
2. 앱의 **⚙ 설정 → 가상 마이크**에서 보낼 장치를 확인합니다. 설치된 가상 장치를 자동으로 찾아 고릅니다.
3. 위쪽 **🎙 가상 마이크** 버튼을 눌러 켭니다. 켜지면 버튼이 파란색이 됩니다.
4. Discord 같은 앱의 음성 설정에서 입력 장치(마이크)를 표의 **다른 앱의 마이크** 장치로 고릅니다.
5. 평소처럼 텍스트를 입력하면 그 앱에 마이크 소리로 들어갑니다.

- **내 스피커로도 같이 듣기** (설정, 기본 켜짐): 마이크로 보내면서 내 스피커에서도 재생해, 무엇이 나갔는지 들을 수 있습니다.
- 버튼을 다시 누르면 꺼지고, 원래대로 기본 스피커로만 재생합니다.
- 켜 둔 상태에서 가상 장치가 사라지면 기본 스피커로 재생하고 기록에 안내를 표시합니다.

### 설정 항목

**Supertonic**
- 목소리: 여성 F1–F5, 남성 M1–M5
- 언어: 자동(한글 → 한국어, 가나 → 일본어, 알파벳 → 영어) 또는 31개 언어 중 직접 선택
- 품질(스텝): 낮을수록 빠르고 높을수록 깨끗함. 기본 8
- 속도: 0.7–2.0배

**TTS 서버**
- 주소: 예) `http://127.0.0.1:8100/api/tts`
- user 값: 요청 본문의 `user` 필드

서버는 아래 형식을 따라야 합니다.

| 항목 | 값 |
|---|---|
| 요청 | `POST <주소>`, `Content-Type: application/json` |
| 본문 | `{"text": "읽을 문장", "user": "tts-player"}` |
| 응답 | `audio/wav` |

**OS 기본 음성**
- 목소리: 설치된 목소리 중 선택. 한국어 목소리가 없으면 Windows는 *설정 → 시간 및 언어 → 음성*, macOS는 *시스템 설정 → 손쉬운 사용 → 읽기 및 말하기*에서 추가
- 속도: 0.5–2.0배

설정과 모델은 아래 위치에 저장됩니다.

| | Windows | macOS |
|---|---|---|
| 설정 | `%APPDATA%\TTS Player\settings.json` | `~/Library/Application Support/TTS Player/settings.json` |
| 모델 | `%APPDATA%\TTS Player\models\supertonic-3\` | `~/Library/Application Support/TTS Player/models/supertonic-3/` |

모델은 설정 화면의 **삭제** 버튼으로 지울 수 있습니다.

## 개발

Node.js 22 이상이 필요합니다. 명령은 모두 `src` 폴더에서 실행합니다.

```sh
cd src
npm install
npm start          # 개발 모드로 실행
npm test           # 단위 테스트
npm run dist:win   # Windows: src/dist/TTS-Player-<버전>-win-x64.exe
npm run dist:mac   # macOS(Apple Silicon Mac에서만): src/dist/*.dmg, *.zip
```

> VS Code 터미널에서는 `ELECTRON_RUN_AS_NODE=1` 환경변수 때문에 `npm start`가 창 없이 실패할 수 있습니다. 먼저 이 변수를 지우세요. PowerShell은 `Remove-Item Env:ELECTRON_RUN_AS_NODE`, macOS는 `unset ELECTRON_RUN_AS_NODE`입니다.

### 폴더 구성

```
.github/
  workflows/ci.yml        push · PR 마다 단위 테스트
  workflows/release.yml   v* 태그를 올리면 Windows · macOS 빌드 후 Release 생성
  dependabot.yml          의존성 · Actions 버전 업데이트 PR (월 1회)
  ISSUE_TEMPLATE/         버그 신고 · 기능 제안 양식
src/
  main.js                 메인 프로세스: 창 생성, 엔진 선택, IPC
  preload.js              화면에 window.tts API 를 노출하는 브리지
  settings.js             설정 파일 읽기 · 쓰기 · 값 검증
  wav.js                  PCM → WAV 변환
  engines/
    supertonic.js         Supertonic-3 모델 다운로드 · 추론 (onnxruntime-node)
    supertonic-text.js    텍스트 전처리 · 문장 나누기 · 언어 감지
    server.js             HTTP TTS 서버 호출
    system.js             Windows SAPI · macOS say
  index.html · renderer.js · style.css   화면 (라이트/다크 모드 자동)
  test/                   단위 테스트 (node:test)
```

### 릴리스

```sh
# src/package.json 의 version 을 올린 뒤
git tag v2.0.0
git push origin v2.0.0
```

GitHub Actions가 Windows · macOS에서 빌드해 Release를 만들고 파일을 올립니다.

## Supertonic 구현 메모

`engines/supertonic*.js`는 공식 Python 패키지 [`supertonic`](https://pypi.org/project/supertonic/) 1.3.1의 추론 과정을 그대로 JavaScript로 옮긴 것입니다. 텍스트 전처리와 문장 나누기 결과가 Python과 같은지 확인했습니다. 모델은 Python 패키지와 같은 커밋(`724fb5a`)에 고정해 Hugging Face에서 받습니다.

## 라이선스

- 이 저장소의 코드는 [MIT 라이선스](LICENSE)를 따릅니다. 소프트웨어는 "있는 그대로" 제공되며, 어떤 보증도 하지 않고 사용으로 생긴 문제에 책임지지 않습니다.
- `src/engines/supertonic*.js`는 Supertone Inc.의 [supertonic-py](https://github.com/supertone-inc/supertonic-py)(MIT 라이선스)를 옮긴 것입니다. 원저작권 고지는 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)에 있습니다.
- Supertonic 모델은 Supertone Inc.의 것으로 [OpenRAIL-M 라이선스](https://huggingface.co/Supertone/supertonic-3/blob/main/LICENSE)를 따릅니다. 모델 파일은 이 저장소나 배포 파일에 들어 있지 않고, 사용자가 앱에서 직접 내려받습니다. 모델을 내려받아 쓰면 이 라이선스의 사용 제한에 동의하는 것이며, 만든 음성을 쓰는 책임은 사용자에게 있습니다.
- 배포 파일에는 Electron, Chromium, ONNX Runtime 등 제3자 소프트웨어가 들어 있고, 각각 자기 라이선스를 따릅니다. 고지는 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)와 앱 안의 라이선스 파일(`LICENSE.txt`, `THIRD_PARTY_NOTICES.md`, `LICENSE.electron.txt`, `LICENSES.chromium.html`)에 있습니다.
- 이 프로젝트는 Supertone Inc.와 관계없는 비공식 개인 프로젝트입니다. Supertone, Supertonic을 비롯한 이름과 상표는 각 소유자의 것입니다.
