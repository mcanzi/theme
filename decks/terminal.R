title_bar <- function(title) {
  circles <- sprintf('<circle cx="%d" cy="6" r="5"/>', c(6, 26, 46))
  sprintf('<div class="title-bar"><svg viewBox="0 0 52 12" aria-hidden="true">%s</svg>%s</div>', paste(circles, collapse = ""), title)
}
terminal <- function(folder, commands, responses) {
  lines <- strsplit(responses, "\n", fixed = TRUE)
  start <- c(0.8, rep(0, length(commands) - 1))
  typed_at <- start + nchar(commands) * 0.06
  waits <- c(0, typed_at + 0.3 * lengths(lines) + 0.3)
  prompt <- \(command, start = 0) sprintf(
    '<div class="command"><span class="folder">%s</span> $ <span class="typed" style="--characters: %d; --start: %.1fs">%s</span></div>',
    folder, nchar(command), start, htmltools::htmlEscape(command)
  )
  steps <- vapply(seq_along(commands), \(i) {
    output <- sprintf('<div class="output" style="--at: %.2fs">%s</div>', typed_at[i] + 0.3 * seq_along(lines[[i]]),
                      htmltools::htmlEscape(lines[[i]]))
    sprintf('<div class="step%s" style="--wait: %.2fs; --sent: %.2fs">%s%s</div>', if (i > 1) " fragment custom" else "",
            waits[i], typed_at[i] + 0.2, prompt(commands[i], start[i]), paste(output, collapse = ""))
  }, character(1))
  cat("```{=html}\n", sprintf('<div class="window terminal" data-pause="cursor" role="group" aria-label="Terminal in the folder %s">', folder),
      title_bar(folder), '<div class="screen">', steps,
      sprintf('<div style="--wait: %.2fs">%s</div>', waits[length(waits)], prompt("")), "</div></div>", "\n```\n", sep = "")
}
