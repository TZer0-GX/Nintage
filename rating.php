<?php
require __DIR__.'/includes/bootstrap.php';

$gameId = filter_input(INPUT_POST, 'game_id', FILTER_VALIDATE_INT);
if (!$gameId) { http_response_code(400); exit('Jeu invalide.'); }

if (!current_user()) {
    flash('Tu dois être connecté à un compte pour noter un jeu.','error');
    redirect('login.php');
}

verify_csrf();
require_interaction_permission();
$ratingRaw = str_replace(',', '.', trim((string)($_POST['rating'] ?? '')));
$rating = filter_var($ratingRaw, FILTER_VALIDATE_FLOAT);
if ($rating === false || $rating < 0.5 || $rating > 5 || fmod((float)$rating, 0.5) !== 0.0) {
    flash('Choisis une note comprise entre 0,5 et 5 étoiles, par demi-étoile.','error');
    redirect('game.php?id='.$gameId.'#rating');
}
$check = $pdo->prepare('SELECT id FROM games WHERE id=:id LIMIT 1');
$check->execute(['id'=>$gameId]);
if (!$check->fetchColumn()) { http_response_code(404); exit('Jeu introuvable.'); }
$stmt = $pdo->prepare('INSERT INTO ratings(user_id,game_id,rating) VALUES(:user,:game,:rating) ON DUPLICATE KEY UPDATE rating=VALUES(rating), updated_at=CURRENT_TIMESTAMP');
$stmt->execute(['user'=>current_user()['id'],'game'=>$gameId,'rating'=>number_format((float)$rating,1,'.','')]);
flash('Ta note a bien été enregistrée. Tu peux la modifier à tout moment.','success');
redirect('game.php?id='.$gameId.'#rating');
