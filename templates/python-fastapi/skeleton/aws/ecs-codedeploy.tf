# Optional AWS ECS Fargate + CodeDeploy Blue/Green Variant (use when deployTarget=ecs-codedeploy; CodeDeploy does not target EKS)
resource "aws_codedeploy_app" "ecs" {
  compute_platform = "ECS"
  name             = "{{ values.name }}-ecs-app"
}
