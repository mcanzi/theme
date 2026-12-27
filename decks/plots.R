if (!l10n_info()[["UTF-8"]]) invisible(Sys.setlocale("LC_CTYPE", "en_US.UTF-8"))

list2env(slide_palette, envir = environment())

knitr::opts_chunk$set(
  comment = "",
  collapse = FALSE,
  class.output = "r-output",
  class.message = "r-output r-message",
  class.warning = "r-output r-message"
)

plot_font <- ""
heading_font <- ""
if (requireNamespace("systemfonts", quietly = TRUE)) {
  plot_font <- "Fira Sans Slides"
  if (!plot_font %in% systemfonts::registry_fonts()$family) {
    systemfonts::register_font(
      plot_font,
      plain = "fonts/FiraSans-Regular.ttf",
      bold = "fonts/FiraSans-Bold.ttf"
    )
  }
  heading_font <- "Charis Slides"
  if (!heading_font %in% systemfonts::registry_fonts()$family) {
    systemfonts::register_font(heading_font, plain = "fonts/Charis-Regular.ttf")
  }
}

plot_text_size <- 72 * 10 * slide_text_size / slide_width
plot_small_size <- plot_text_size * slide_small_size / slide_text_size
plot_fine_size <- plot_text_size * slide_fine_size / slide_text_size
ggplot2::theme_set(
  ggplot2::theme_minimal(base_size = plot_text_size, base_family = plot_font) +
    ggplot2::theme(
      plot.background = ggplot2::element_rect(fill = "transparent", colour = NA),
      panel.background = ggplot2::element_rect(fill = "transparent", colour = NA),
      panel.grid = ggplot2::element_line(colour = vine),
      panel.grid.minor = ggplot2::element_blank(),
      text = ggplot2::element_text(colour = mist),
      geom = ggplot2::element_geom(ink = mist, paper = floor_col, accent = pandan),
      axis.text = ggplot2::element_text(colour = muted, size = plot_small_size),
      strip.text = ggplot2::element_text(colour = mist, hjust = 0, size = ggplot2::rel(1)),
      legend.title = ggplot2::element_text(size = plot_small_size),
      legend.text = ggplot2::element_text(size = plot_small_size),
      plot.title = ggplot2::element_text(size = ggplot2::rel(1)),
      plot.caption = ggplot2::element_text(size = plot_small_size),
      legend.position = "bottom"
    )
)
for (geom in c("text", "label")) {
  ggplot2::update_geom_defaults(geom, list(family = plot_font, size = plot_text_size / ggplot2::.pt))
}
plot_series <- c(kingfisher, pandan, hornbill, orchid, strong)
options(ggplot2.discrete.colour = plot_series, ggplot2.discrete.fill = plot_series)
