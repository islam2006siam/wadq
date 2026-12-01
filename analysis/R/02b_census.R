# 02b_census.R — cities of Saudi Arabia and their population at the 2022 census.
# Source page (saved as downloaded): citypopulation.de, which compiles the
# General Authority for Statistics census. The page lists every urban locality
# of about 20,000 inhabitants or more, with its region code.
# Used for: portfolio weights of the six study cities, the share of the
# population they hold, and how many cities a national roll-out would reach.
source("R/00_config.R")

pg  <- paste(readLines(CENSUS_FILE, encoding = "UTF-8", warn = FALSE), collapse = "\n")
cells <- function(tr) { x <- regmatches(tr, gregexpr("(?s)<t[dh][^>]*>.*?</t[dh]>", tr, perl = TRUE))[[1]]; trimws(gsub("<[^>]+>", "", x)) }
table_rows <- function(id) {
  tb <- regmatches(pg, regexpr(sprintf('(?s)<table[^>]*id="%s".*?</table>', id), pg, perl = TRUE))
  lapply(regmatches(tb, gregexpr("(?s)<tr[^>]*>.*?</tr>", tb, perl = TRUE))[[1]], cells)
}
num <- function(x) as.numeric(gsub("[^0-9]", "", x))

# cities: name, region code, Arabic name, census 1992, 2004, 2010, 2022
cc <- Filter(function(x) length(x) >= 7, table_rows("ts"))
census <- rbindlist(lapply(cc, function(x) data.table(name = x[1], region = x[2], name_ar = x[3], pop2022 = num(x[7]))))
census <- census[!is.na(pop2022) & grepl("^[A-Z]{3}$", region)][order(-pop2022)]      # drops the header row
census[, rank := seq_len(.N)]
# regions table: the last row is the national total; column 9 is the 2022 census
rr <- Filter(function(x) length(x) >= 9 && grepl("^[A-Z]{3}$", x[2]), table_rows("tl"))
nat <- rr[[which(vapply(rr, function(x) grepl("^Saudi Arabia", x[1]), logical(1)))]]
nat_pop <- num(nat[9])
stopifnot(nrow(census) > 100, nat_pop > 3e7, nat_pop < 4e7)
# the six study cities must be found in the table with the populations used as weights
m <- match(CITIES$pop2022, census$pop2022); stopifnot(!anyNA(m))
fwrite(census, file.path(PROC, "census_cities_2022.csv"))

big <- census[pop2022 >= 1e5]
cov <- list(source = CENSUS_URL, census = "May 2022", national_population = nat_pop,
            localities_listed = nrow(census), smallest_listed = min(census$pop2022),
            cities_100k = nrow(big), cities_100k_population = sum(big$pop2022), cities_100k_share = sum(big$pop2022) / nat_pop,
            cities_100k_regions = uniqueN(big$region), regions_total = length(rr) - 1L,
            study_cities = nrow(CITIES), study_population = sum(CITIES$pop2022), study_share = sum(CITIES$pop2022) / nat_pop,
            study_regions = uniqueN(census$region[m]), study_ranks = census$rank[m],
            study_share_of_100k = sum(CITIES$pop2022) / sum(big$pop2022))
save_json(cov, file.path(OUT, "coverage.json"))
cat("Census cities:", nrow(census), "| national population", nat_pop, "\n"); str(cov)
print(big[, .(rank, name, region, pop2022)])
