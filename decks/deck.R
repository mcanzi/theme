qr_for <- function(url) {
  modules <- qrcode::qr_code(url)
  runs <- unlist(lapply(seq_len(nrow(modules)), \(row) {
    line <- rle(modules[row, ])
    width <- line$lengths[line$values]
    sprintf("M%d %dh%dv1h-%dz", (cumsum(line$lengths) - line$lengths)[line$values], row - 1L, width, width)
  }))
  size <- nrow(modules)
  svg <- sprintf('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" shape-rendering="crispEdges"><path fill="%s" d="%s"/></svg>',
                 size, size, floor_col, paste(runs, collapse = ""))
  file <- tempfile(fileext = ".svg")
  writeLines(svg, file)
  xfun::base64_uri(file)
}

lecture_file <- sub("\\..*$", ".html", sub("^tutorial_", "tutorials/", basename(knitr::current_input())))
lecture_number <- if (grepl("^[0-9]{2}_", lecture_file)) as.integer(substr(lecture_file, 1, 2)) else 0L
lecture_count <- if (lecture_number > 0) length(list.files(pattern = "^[0-9]{2}_.*\\.qmd$")) else 0L
lecture_label <- if (lecture_number > 0) sprintf('"Lecture %d of %d"', lecture_number, lecture_count) else "none"
slides_url <- if (nzchar(slide_repo)) paste0("https://mcanzi.de/", slide_repo, "/", lecture_file)
qr_uri <- if (nzchar(slide_repo)) qr_for(slides_url)

title_style <- function() {
  deck <- knitr::knit_global()
  style <- sprintf(paste0('<style>:root { --qr: url("%s"); --qr-label: "mcanzi.de/\\200B %s"; --lecture: %s; ',
                          '--lecture-number: %d; --lecture-count: %d; }</style>'),
                   deck$qr_uri, slide_repo, deck$lecture_label, deck$lecture_number, deck$lecture_count)
  c("", "```{=html}", style, "```", "")
}

if (nzchar(slide_repo) && identical(knitr::pandoc_to(), "revealjs")) knitr::knit_hooks$set(document = \(x) c(x, title_style()))
