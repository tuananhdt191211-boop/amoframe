"""
Bảng màu các màn mở dựng từ đồ vật và khung cảnh (render-fan / flower / cards / objects / scenes.py), dùng chung cho
tint-envelope.py (pha màu) và opening-objects.py (đường đi của chữ, màu chữ).
Mỗi kiểu: tiền tố tên bộ = tên cảnh, rồi các màu: tên -> (màu chính, màu phụ, sáp / ruy băng, nền). None = kiểu đó không có vùng này.
"""
W = "#ffffff"
OBJECTS = {
    # quạt giấy: màu quạt, nền đá
    "quat": {"hong": ("#d9a0a4", W, W, "#e6dad3"), "do": ("#a3252b", W, W, "#dccabb"), "kem": ("#e9dcc4", W, W, "#b9a58c"), "reu": ("#8ba083", W, W, "#dedacd"), "cham": ("#34507c", W, W, "#d3d3d0"), "tim": ("#a893c0", W, W, "#e0d9dd")},
    # hoa trên nước: màu cánh, nền nước
    "hoa": {"hong": ("#eab6bd", W, W, "#3d4a45"), "trang": ("#f3ece2", W, W, "#31443f"), "do": ("#8f1a2e", W, W, "#33262a"), "dao": ("#f0b795", W, W, "#4b4a42"), "tim": ("#b79ad0", W, W, "#33344c")},
    # thư gập ba: giấy ngoài, -, sáp
    "gapba": {"kem": ("#e9e0cf", "#e9e0cf", "#8c2f2f", W), "hong": ("#e3bcbc", "#e3bcbc", "#8a3a50", W), "xanh": ("#b4c5d2", "#b4c5d2", "#27405f", W), "reu": ("#b9c3a6", "#b9c3a6", "#38502f", W), "nau": ("#cda883", "#cda883", "#5a2f1c", W)},
    # thiệp trái tim: bìa, lót
    "tim": {"do": ("#a8242e", "#8b1a24", W, W), "hong": ("#e2a3ab", "#cf7f8c", W, W), "ruou": ("#6d1f30", "#571625", W, W), "kem": ("#eadcc8", "#c9a27c", W, W), "tim": ("#b9a2cc", "#8f74a8", W, W), "xanh": ("#7f9fb8", "#5b7d99", W, W)},
    # sách bọc vải: bìa, lót, ruy băng, vải trải
    "sach": {"reu": ("#2f5140", "#efe7d6", "#b08a42", "#dcd4c4"), "navy": ("#27375a", "#ece6da", "#b8934f", "#d5d3cd"), "ruou": ("#6b2230", "#f0e3da", "#b8934f", "#dccdc2"), "kem": ("#dcc9aa", "#f3ebdd", "#8a5a3a", "#b9a68d"), "hong": ("#d29a9d", "#f4e8e3", "#8c4a58", "#e6d9d3"), "than": ("#3a3a3c", "#e9e6e0", "#9a7b4a", "#cfcbc5")},
    # thiệp gập, đai lụa: giấy, lót, đai và sáp, nền đá
    "gap": {"reu": ("#efe9db", "#efe9db", "#5f7a63", "#7f9a83"), "hong": ("#f2e4df", "#f2e4df", "#b5626f", "#dcb3b0"), "do": ("#f1e5d5", "#f1e5d5", "#97222a", "#b9544c"), "xanh": ("#eceeee", "#eceeee", "#3e5f86", "#9db2c6"), "nau": ("#efe3d1", "#efe3d1", "#8a5a36", "#c3a486"), "tim": ("#efe9ef", "#efe9ef", "#77599a", "#b9a8cb")},
    # thiệp hai cánh dập nổi: bìa, lót, sáp
    "canh": {"do": ("#9c2029", "#efd9b4", "#c0964c", W), "kem": ("#efe6d3", "#e3d3b8", "#b28a48", W), "hong": ("#dfaeb1", "#f4e6e1", "#9a4458", W), "reu": ("#4f6b56", "#ece5d2", "#b28a48", W), "navy": ("#2b3c63", "#e6e2d8", "#b99a5c", W), "tim": ("#ab96c4", "#efe9ef", "#604688", W), "xanh": ("#a9c1cf", "#eef0ee", "#2f5273", W)},
    # rèm nhung: rèm, -, -, tường
    "rem": {"do": ("#8f1f2a", W, W, "#ecdccb"), "ruou": ("#5c1a2a", W, W, "#e6d9cf"), "hong": ("#cf8f96", W, W, "#f0e4de"), "reu": ("#2c4d3e", W, W, "#e4dfd0"), "navy": ("#25345a", W, W, "#dcdcd8"), "tim": ("#5b3f78", W, W, "#e5dee6"), "dong": ("#a9814c", W, W, "#f0e6d4")},
    # bảng quay phim: mặt bảng, -, -, nền đá
    "phim": {"than": ("#26292b", W, W, "#cfc3b3"), "reu": ("#26392f", W, W, "#c3c4b4"), "ruou": ("#4a1c25", W, W, "#d9c2ba"), "navy": ("#1f2c47", W, W, "#c0c7ce")},
    # cửa gỗ sơn: cửa, -, -, tường
    "cua": {"reu": ("#6f8577", W, W, "#e6dccd"), "xanh": ("#7f9db3", W, W, "#e8e4da"), "do": ("#8c2b2b", W, W, "#ead6bd"), "hong": ("#d3a09d", W, W, "#efe2d8"), "trang": ("#e6e0d4", W, W, "#cdbfae"), "than": ("#3b4247", W, W, "#d9d5cd"), "nau": ("#8a5d3e", W, W, "#e7d8c4")},
    # ống kính: vành kim loại
    "kinh": {"bac": ("#8f8d88", W, W, W), "than": ("#2b2b2d", W, W, W), "dong": ("#94713f", W, W, W)},
    # vé trong bao da: bao, băng màu trên vé
    "ve": {"navy": ("#23395b", "#b5553f", W, W), "do": ("#7d2329", "#c0964c", W, W), "reu": ("#35523f", "#c09a52", W, W), "nau": ("#8b5a38", "#45674f", W, W), "hong": ("#cf9a98", "#8f4455", W, W), "den": ("#2b2a2c", "#a8894f", W, W)},
    # xấp ảnh: bao giấy, -, dây
    "anh": {"kraft": ("#c9ab84", W, "#6b3a22", W), "hong": ("#dbb0ad", W, "#8a4152", W), "xanh": ("#a9bcc6", W, "#30506c", W), "reu": ("#9caa8c", W, "#3c5236", W)},
    # polaroid: vải trải
    "pola": {"kem": (W, W, W, "#d2c6b6"), "hong": (W, W, W, "#dcb9b5"), "xanh": (W, W, W, "#a9bccb"), "reu": (W, W, W, "#9fae98"), "than": (W, W, W, "#4a4848")},
    # hộp quà: hộp, giấy lót, nơ
    "qua": {"reu": ("#8fa79a", "#f3ece0", "#c0a064", W), "do": ("#9b232b", "#f3e6d8", "#d8bd86", W), "hong": ("#e0b0b2", "#f7ece8", "#a34d62", W), "kem": ("#eadfca", "#f5eee2", "#8a5a3a", W), "xanh": ("#8fb0c6", "#eff1f0", "#f0ebe0", W), "den": ("#2f2e30", "#ebe5da", "#b8955a", W)},
    # tráp sơn mài: vỏ, lòng
    "trap": {"do": ("#7a141c", "#a8242a", W, W), "den": ("#1f1b1b", "#8a1b20", W, W), "nau": ("#4a2616", "#8c4a26", W, W), "luc": ("#1d3b32", "#2f5a4a", W, W), "lam": ("#1d2b4a", "#34507c", W, W)},
    # hộp nhẫn nhung: vỏ, đệm
    "nhan": {"luc": ("#27493f", "#f0e6d6", W, W), "do": ("#7c1c28", "#f2e4d4", W, W), "navy": ("#22315a", "#ece8e0", W, W), "hong": ("#d59ca2", "#f7ebe6", W, W), "tim": ("#6a4d8c", "#efe8f0", W, W), "than": ("#363438", "#ece6dc", W, W)},
    # bóng bay: ba màu bóng, tường
    "bong": {"hong": ("#dfa5a5", "#f3e9e0", "#b9835f", "#efe4da"), "xanh": ("#9dbbd0", "#f2f0ea", "#c9b28c", "#e6ebec"), "kem": ("#e3cfae", "#f5efe4", "#b08a52", "#efe7da"), "do": ("#b3262e", "#f3e4d6", "#d9b06c", "#efdccb"), "tim": ("#b9a2d0", "#f3edf3", "#d9a3b4", "#e9e2ec")},
    # đĩa than: bìa, nhãn đĩa
    "dia": {"kem": ("#c9b79c", "#a8473a", W, W), "do": ("#93282c", "#d9b98a", W, W), "reu": ("#55705c", "#d6b06a", W, W), "xanh": ("#6f8fa8", "#d98c6a", W, W), "den": ("#302f31", "#b3343a", W, W)},
    # giấy can, dải lụa: giấy lót dưới, giấy can, dải lụa và sáp, nền đá
    "lua": {"hong": ("#d6a3a5", "#f2ece6", "#8c3944", "#e0d6cc"), "do": ("#9b2a2e", "#f3eadd", "#7c1720", "#dfcdbb"), "reu": ("#8ba08a", "#f0eee4", "#44604b", "#d8d6c8"), "xanh": ("#8facc2", "#f0f1ef", "#345777", "#d5dadc"), "dong": ("#c9a878", "#f4eee1", "#8c6232", "#e3d8c6"), "tim": ("#ab97c0", "#f1edf2", "#5f4582", "#ddd6e0"), "than": ("#5c5b5d", "#efedea", "#2f2e31", "#d0cdc9")},
    # quả cầu tuyết: tường phía sau
    "tuyet": {"xanh": (W, W, W, "#b3c3cc"), "hong": (W, W, W, "#dcbcb8"), "do": (W, W, W, "#8e3436"), "dem": (W, W, W, "#38465e")},
    # đèn trời: màu cố định
    "den": {"dem": (W, W, W, W)},
    # mặt dây chuyền bầu dục: -, lụa lót nắp, dải lụa, khăn trải
    "mat": {"hong": (W, "#f3dfe0", "#d99aa5", "#efdfdc"), "xanh": (W, "#e0e9f1", "#8fb0cb", "#e1e7eb"), "kem": (W, "#f5ecdc", "#c6a473", "#ebe2d2"), "ruou": (W, "#f2e1dc", "#7e2636", "#dccbc4")},
    # ly sâm panh: tường
    "ly": {"kem": (W, W, W, "#dccab6"), "hong": (W, W, W, "#dfb9b2"), "reu": (W, W, W, "#a9b49d"), "ruou": (W, W, W, "#7a3a42")},
}

# Mây trời (render-clouds.py): trời trên, trời giữa, trời dưới, nắng, bóng mây
SKIES = {
    "may-xanh": ("#3f74ad", "#86aed2", "#d3e2ec", "#fff4e4", "#9db4d2"),
    "may-hong": ("#7f86b4", "#d9a6b4", "#f6d3c2", "#ffe2cf", "#b295b8"),
    "may-vang": ("#6f8fae", "#dfc096", "#fae3b6", "#ffeed3", "#b59c98"),
    "may-tim": ("#4b4a7d", "#9a86b5", "#e3bfcb", "#ffdcd8", "#8a80ae"),
    "may-dem": ("#0f1a33", "#24365c", "#50658c", "#c9d6f2", "#33456e"),
}
