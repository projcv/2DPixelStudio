# Hành Trình Hạt Năng Lượng Pixel
VIDEO_ID: pixel_demo_01
BGM: heroic

## SCENE 1: Sân Đá Cổ Ngoài Trời
[ENV] outdoor | day
[BADGE] > SLOW
[CAMERA] zoom | 1.15
[PARTICLE] dust
KỂ CHUYỆN: Trên khoảng sân đá cổ, kỹ sư Minh chuẩn bị kích hoạt lõi năng lượng đầu tiên.
Minh: Lan ơi, giữ chắc đèn tín hiệu nhé!
Lan: Sẵn sàng rồi, phóng đi!
[ACTION] Minh | throw | toX=108
[SFX] whoosh

## SCENE 2: Cắt Lớp Tác Động Vi Mô
[ENV] cross_section | macro
[TRANSITION] rewind_glitch
[BADGE] << REWIND
[CAMERA] shake | 1.25
[PARTICLE] sparks
[CALLOUT] ENERGY CORE | 135 | 255 | 48 | 120
KỂ CHUYỆN: Quan sát ở cấp độ cắt lớp, sóng xung kích xuyên qua từng tầng vật chất và kích hoạt phản ứng tái tạo.
[SFX] impact

## SCENE 3: Phục Hồi Dưới Ánh Đèn Đêm
[ENV] cityscape | night
[TRANSITION] fade
[BADGE] >> HOURS
[PARTICLE] rain
[CAMERA] pan_right | 1.1
Minh: Hệ thống đã ổn định hoàn toàn.
KỂ CHUYỆN: Toàn bộ chu trình hoàn tất, mở ra chương mới cho thành phố pixel.
